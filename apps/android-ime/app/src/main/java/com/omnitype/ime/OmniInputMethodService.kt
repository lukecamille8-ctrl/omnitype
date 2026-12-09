package com.omnitype.ime

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.inputmethodservice.InputMethodService
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.HapticFeedbackConstants
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.Button
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView

class OmniInputMethodService : InputMethodService() {
    private var rootView: View? = null
    private var db: SeptanteDatabaseHelper? = null
    private var shiftOn = false
    private var tb1Collapsed = false
    private var tb2Collapsed = false
    private var voiceReceiverRegistered = false
    private var currentPolicy = FieldPolicy(false, false, "alpha", true, true, "OmniType • alpha")
    private val undoStack = ArrayDeque<String>()
    private val redoStack = ArrayDeque<String>()
    private val voiceReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (currentPolicy.isPasswordRestricted) return
            val transcript = intent?.getStringExtra(VoiceCaptureActivity.EXTRA_TRANSCRIPT).orEmpty()
            if (intent?.getStringExtra(VoiceCaptureActivity.EXTRA_MODE) == VoiceCaptureActivity.MODE_COMMANDS) {
                runVoiceCommand(transcript)
            } else if (transcript.isNotBlank()) {
                currentInputConnection?.commitText(transcript, 1)
                undoStack.addLast(transcript)
                redoStack.clear()
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        db = SeptanteDatabaseHelper(this)
        val filter = IntentFilter("$packageName.action.INSERT_VOICE_TRANSCRIPT")
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(voiceReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(voiceReceiver, filter)
        }
        voiceReceiverRegistered = true
    }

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
            val before = currentInputConnection?.getTextBeforeCursor(1000, 0)?.toString().orEmpty()
            if (before.isNotEmpty()) {
                currentInputConnection?.setSelection(before.length - 1, before.length - 1)
            }
        }
        view.findViewById<Button>(R.id.tbCursorRightBtn).setOnClickListener {
            val before = currentInputConnection?.getTextBeforeCursor(1000, 0)?.toString().orEmpty()
            currentInputConnection?.setSelection(before.length + 1, before.length + 1)
        }
        view.findViewById<Button>(R.id.tbDelWordBtn).setOnClickListener {
            val before = currentInputConnection?.getTextBeforeCursor(64, 0)?.toString().orEmpty()
            val match = Regex("\\S+\\s*$").find(before)
            if (match != null) currentInputConnection?.deleteSurroundingText(match.value.length, 0)
        }
        view.findViewById<Button>(R.id.tbSelectAllBtn).setOnClickListener {
            currentInputConnection?.performContextMenuAction(android.R.id.selectAll)
        }

        // Toolbar 2: 7 Tools with Omni AI in 4th center slot
        view.findViewById<Button>(R.id.t2TranslateBtn).setOnClickListener {
            rwBody.text = if (currentPolicy.isPasswordRestricted) "Disabled in password field." else "OmniType Translate ready (separate source/target buffers)."
            rw.visibility = View.VISIBLE
        }
        view.findViewById<Button>(R.id.t2VaultBtn).setOnClickListener {
            if (currentPolicy.isPasswordRestricted) {
                rwBody.text = "Clipboard Vault disabled in password field."
            } else {
                val selected = currentInputConnection?.getSelectedText(0)?.toString().orEmpty()
                if (selected.isNotEmpty()) {
                    db?.saveClip(selected.take(40), selected)
                }
                val recent = db?.searchClips("").orEmpty()
                rwBody.text = "OmniType Vault (${recent.size} saved clips): " +
                    (recent.take(3).joinToString(" | ") { it.title }.ifEmpty { "Highlight text & tap Vault to save." })
            }
            rw.visibility = View.VISIBLE
        }
        view.findViewById<Button>(R.id.t2SelectBtn).setOnClickListener {
            if (currentPolicy.isPasswordRestricted) {
                rwBody.text = "Selection actions disabled in password field."
            } else {
                val selected = currentInputConnection?.getSelectedText(0)?.toString().orEmpty()
                rwBody.text = if (selected.isNotEmpty()) "Selected (${selected.length} chars): $selected" else "Highlight text in host app to transform with Omni AI."
            }
            rw.visibility = View.VISIBLE
        }
        view.findViewById<Button>(R.id.t2SeptanteAiBtn).setOnClickListener {
            triggerHaptic(isAiAction = true)
            rwBody.text = "Omni AI Workspace — Type. Think. Do. (Local-first, reversible, zero keystroke logs)."
            rw.visibility = View.VISIBLE
        }
        view.findViewById<Button>(R.id.t2CalcBtn).setOnClickListener {
            val selected = currentInputConnection?.getSelectedText(0)?.toString().orEmpty()
            rwBody.text = if (selected.isNotEmpty()) {
                runCatching { "Result: ${MathEngine.evaluate(selected)}" }.getOrElse { "Highlight a math expression like (2+3)*4 to solve locally." }
            } else {
                "Deterministic Calculator ready (2+3*4 = ${MathEngine.evaluate("2+3*4")}). Highlight expression & tap Calc."
            }
            rw.visibility = View.VISIBLE
        }
        view.findViewById<Button>(R.id.t2VoiceBtn).setOnClickListener {
            if (currentPolicy.isPasswordRestricted) {
                rwBody.text = "Voice input is disabled in password fields."
                rw.visibility = View.VISIBLE
            } else {
                startActivity(Intent(this, VoiceCaptureActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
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
            if (currentPolicy.isPasswordRestricted) "Password Mode" else "OmniType"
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
            val bottom = when (currentPolicy.layoutMode) {
                "email" -> listOf("@", "space", ".com", "⏎")
                "url" -> listOf("/", "space", ".", "⏎")
                else -> listOf("space", ".", "⏎")
            }
            listOf(
                listOf("q", "w", "e", "r", "t", "y", "u", "i", "o", "p"),
                listOf("a", "s", "d", "f", "g", "h", "j", "k", "l"),
                listOf("⇧", "z", "x", "c", "v", "b", "n", "m", "⌫"),
                bottom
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
            "⇧" -> { shiftOn = !shiftOn; renderKeys() }
            "⌫" -> ic.deleteSurroundingText(1, 0)
            "space" -> { ic.commitText(" ", 1); undoStack.addLast(" ") }
            "⏎" -> ic.commitText("\n", 1)
            else -> {
                val out = if (shiftOn && key.length == 1) key.uppercase() else key
                ic.commitText(out, 1)
                undoStack.addLast(out)
                if (shiftOn) { shiftOn = false; renderKeys() }
            }
        }
    }

    private fun runVoiceCommand(spoken: String) {
        val command = spoken.trim().lowercase().removeSuffix(".")
        val ic = currentInputConnection ?: return
        when (command) {
            "new line", "line break" -> ic.commitText("\n", 1)
            "delete word" -> {
                val before = ic.getTextBeforeCursor(128, 0)?.toString().orEmpty()
                val word = Regex("\\S+\\s*$").find(before)?.value
                if (word != null) ic.deleteSurroundingText(word.length, 0)
            }
            "undo" -> {
                val previous = undoStack.removeLastOrNull()
                if (previous != null) { ic.deleteSurroundingText(previous.length, 0); redoStack.addLast(previous) }
            }
            "redo" -> {
                val next = redoStack.removeLastOrNull()
                if (next != null) { ic.commitText(next, 1); undoStack.addLast(next) }
            }
            "select all" -> ic.performContextMenuAction(android.R.id.selectAll)
            "move cursor left", "cursor left" -> sendCursorKey(ic, KeyEvent.KEYCODE_DPAD_LEFT)
            "move cursor right", "cursor right" -> sendCursorKey(ic, KeyEvent.KEYCODE_DPAD_RIGHT)
            else -> android.widget.Toast.makeText(this, "No matching voice command. Nothing changed.", android.widget.Toast.LENGTH_SHORT).show()
        }
    }

    private fun sendCursorKey(ic: android.view.inputmethod.InputConnection, keyCode: Int) {
        ic.sendKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, keyCode))
        ic.sendKeyEvent(KeyEvent(KeyEvent.ACTION_UP, keyCode))
    }

    override fun onDestroy() {
        if (voiceReceiverRegistered) unregisterReceiver(voiceReceiver)
        db?.close()
        super.onDestroy()
    }
}
