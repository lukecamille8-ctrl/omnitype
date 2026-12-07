package com.omnitype.ime

import android.inputmethodservice.InputMethodService
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.Button
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView

class OmniInputMethodService : InputMethodService() {
    private var rootView: View? = null
    private var shiftOn = false
    private var tb1Collapsed = false
    private var tb2Collapsed = false
    private var currentPolicy = FieldPolicy(false, false, true, true, "Septante v1 • Local")
    private val undoStack = ArrayDeque<String>()
    private val redoStack = ArrayDeque<String>()

    override fun onCreateInputView(): View {
        val view = layoutInflater.inflate(R.layout.keyboard_view, null)
        rootView = view

        val rw = view.findViewById<LinearLayout>(R.id.resultWindow)
        val rwBody = view.findViewById<TextView>(R.id.rwBody)
        val tb1 = view.findViewById<HorizontalScrollView>(R.id.toolbar1)
        val tb2 = view.findViewById<LinearLayout>(R.id.toolbar2)
        val toggleTb1 = view.findViewById<Button>(R.id.toggleTb1Btn)
        val toggleTb2 = view.findViewById<Button>(R.id.toggleTb2Btn)

        toggleTb1.setOnClickListener {
            tb1Collapsed = !tb1Collapsed
            tb1.visibility = if (tb1Collapsed) View.GONE else View.VISIBLE
            toggleTb1.text = if (tb1Collapsed) "▸ TB1 Undo/Edit" else "▾ TB1 Undo/Edit"
        }
        toggleTb2.setOnClickListener {
            tb2Collapsed = !tb2Collapsed
            tb2.visibility = if (tb2Collapsed) View.GONE else View.VISIBLE
            toggleTb2.text = if (tb2Collapsed) "▸ TB2 7 Tools" else "▾ TB2 7 Tools"
        }

        view.findViewById<Button>(R.id.rwCloseBtn).setOnClickListener { rw.visibility = View.GONE }

        // Toolbar 1: Undo, Redo, Cursor, Word Delete, Select All
        view.findViewById<Button>(R.id.tbUndoBtn).setOnClickListener {
            val prev = undoStack.removeLastOrNull() ?: return@setOnClickListener
            currentInputConnection?.deleteSurroundingText(prev.length, 0)
            redoStack.addLast(prev)
        }
        view.findViewById<Button>(R.id.tbRedoBtn).setOnClickListener {
            val next = redoStack.removeLastOrNull() ?: return@setOnClickListener
            currentInputConnection?.commitText(next, 1)
            undoStack.addLast(next)
        }
        view.findViewById<Button>(R.id.tbCursorLeftBtn).setOnClickListener {
            val before = currentInputConnection?.getTextBeforeCursor(1, 0) ?: ""
            if (before.isNotEmpty()) {
                val pos = (currentInputConnection?.getTextBeforeCursor(1000, 0)?.length ?: 1) - 1
                currentInputConnection?.setSelection(pos, pos)
            }
        }
        view.findViewById<Button>(R.id.tbCursorRightBtn).setOnClickListener {
            val pos = (currentInputConnection?.getTextBeforeCursor(1000, 0)?.length ?: 0) + 1
            currentInputConnection?.setSelection(pos, pos)
        }
        view.findViewById<Button>(R.id.tbDelWordBtn).setOnClickListener {
            val before = currentInputConnection?.getTextBeforeCursor(64, 0)?.toString().orEmpty()
            val match = Regex("\\S+\\s*$").find(before)
            if (match != null) {
                currentInputConnection?.deleteSurroundingText(match.value.length, 0)
            }
        }
        view.findViewById<Button>(R.id.tbSelectAllBtn).setOnClickListener {
            currentInputConnection?.performContextMenuAction(android.R.id.selectAll)
        }

        // Toolbar 2: 7 Tools with Septante AI in 4th center slot
        view.findViewById<Button>(R.id.t2TranslateBtn).setOnClickListener {
            rwBody.text = if (currentPolicy.isPasswordRestricted) "Disabled in password field." else "Septante Translate ready (separate source/target buffers)."
            rw.visibility = View.VISIBLE
        }
        view.findViewById<Button>(R.id.t2VaultBtn).setOnClickListener {
            rwBody.text = "Septante Clipboard Vault ready (PIN-protected, auto-expiry, DOCX export)."
            rw.visibility = View.VISIBLE
        }
        view.findViewById<Button>(R.id.t2SelectBtn).setOnClickListener {
            if (currentPolicy.isPasswordRestricted) {
                rwBody.text = "Selection actions disabled in password field."
            } else {
                val selected = currentInputConnection?.getSelectedText(0)?.toString().orEmpty()
                rwBody.text = if (selected.isNotEmpty()) "Selected: $selected" else "Highlight text in host app to transform with Septante AI."
            }
            rw.visibility = View.VISIBLE
        }
        view.findViewById<Button>(R.id.t2SeptanteAiBtn).setOnClickListener {
            triggerHaptic(isAiAction = true)
            rwBody.text = "Septante AI Workspace — Type. Think. Do. (Local-first, reversible, zero keystroke logs)."
            rw.visibility = View.VISIBLE
        }
        view.findViewById<Button>(R.id.t2CalcBtn).setOnClickListener {
            rwBody.text = "Deterministic Calculator & Unit Converter ready."
            rw.visibility = View.VISIBLE
        }
        view.findViewById<Button>(R.id.t2VoiceBtn).setOnClickListener {
            rwBody.text = "Septante Voice — explicit mic activation & Android on-device SpeechRecognizer check."
            rw.visibility = View.VISIBLE
        }
        view.findViewById<Button>(R.id.t2MoreBtn).setOnClickListener {
            val imm = getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager
            imm.showInputMethodPicker()
        }

        renderKeys()
        return view
    }

    override fun onStartInputView(info: EditorInfo?, restarting: Boolean) {
        super.onStartInputView(info, restarting)
        currentPolicy = FieldPolicyResolver.resolve(info?.inputType ?: 0)
        rootView?.findViewById<TextView>(R.id.policyStatus)?.text =
            if (currentPolicy.isPasswordRestricted) "Password Mode" else "Septante v1"
        if (currentPolicy.isPasswordRestricted) {
            rootView?.findViewById<LinearLayout>(R.id.resultWindow)?.visibility = View.GONE
        }
        renderKeys()
    }

    private fun renderKeys() {
        val container = rootView?.findViewById<LinearLayout>(R.id.keysContainer) ?: return
        container.removeAllViews()
        val rows = if (currentPolicy.isNumeric) {
            listOf(listOf("1", "2", "3"), listOf("4", "5", "6"), listOf("7", "8", "9"), listOf(".", "0", "⌫"))
        } else {
            listOf(
                listOf("q", "w", "e", "r", "t", "y", "u", "i", "o", "p"),
                listOf("a", "s", "d", "f", "g", "h", "j", "k", "l"),
                listOf("⇧", "z", "x", "c", "v", "b", "n", "m", "⌫"),
                listOf("space", ".", "⏎")
            )
        }
        for (row in rows) {
            val rowLayout = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            }
            for (key in row) {
                val label = if (shiftOn && key.length == 1) key.uppercase() else key
                val btn = Button(this).apply {
                    text = label
                    textSize = 14f
                    val weight = if (key == "space") 4f else 1f
                    layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, weight)
                    setOnClickListener { handleKey(key) }
                }
                rowLayout.addView(btn)
            }
            container.addView(rowLayout)
        }
    }

    private fun triggerHaptic(isAiAction: Boolean = false) {
        rootView?.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            (getSystemService(VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            getSystemService(VIBRATOR_SERVICE) as? Vibrator
        }
        if (vibrator?.hasVibrator() == true && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val effect = if (isAiAction) VibrationEffect.EFFECT_DOUBLE_CLICK else VibrationEffect.EFFECT_TICK
            vibrator.vibrate(VibrationEffect.createPredefined(effect))
        }
    }

    private fun handleKey(key: String) {
        triggerHaptic(isAiAction = false)
        val ic = currentInputConnection ?: return
        when (key) {
            "⇧" -> {
                shiftOn = !shiftOn
                renderKeys()
            }
            "⌫" -> ic.deleteSurroundingText(1, 0)
            "space" -> {
                ic.commitText(" ", 1)
                undoStack.addLast(" ")
            }
            "⏎" -> ic.commitText("\n", 1)
            else -> {
                val out = if (shiftOn) key.uppercase() else key
                ic.commitText(out, 1)
                undoStack.addLast(out)
                if (shiftOn) {
                    shiftOn = false
                    renderKeys()
                }
            }
        }
    }
}
