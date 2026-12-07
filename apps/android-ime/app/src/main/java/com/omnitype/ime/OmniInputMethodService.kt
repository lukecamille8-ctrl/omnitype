package com.omnitype.ime

import android.inputmethodservice.InputMethodService
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

class OmniInputMethodService : InputMethodService() {
    private var rootView: View? = null
    private var shiftOn = false
    private var currentPolicy = FieldPolicy(false, false, true, true, "OmniType • Local-First")
    private var lastCommittedBeforeUndo: String? = null

    override fun onCreateInputView(): View {
        val view = layoutInflater.inflate(R.layout.keyboard_view, null)
        rootView = view

        val rw = view.findViewById<LinearLayout>(R.id.resultWindow)
        val rwBody = view.findViewById<TextView>(R.id.rwBody)

        view.findViewById<Button>(R.id.rwCloseBtn).setOnClickListener {
            rw.visibility = View.GONE
        }
        view.findViewById<Button>(R.id.dockSelectBtn).setOnClickListener {
            if (currentPolicy.isPasswordRestricted) {
                rwBody.text = "Selection actions disabled in password field."
            } else {
                val selected = currentInputConnection?.getSelectedText(0)?.toString().orEmpty()
                rwBody.text = if (selected.isNotEmpty()) {
                    "Selected (${selected.length} chars): $selected"
                } else {
                    "Highlight text in the host app or paste into Omni Result Window."
                }
            }
            rw.visibility = View.VISIBLE
        }
        view.findViewById<Button>(R.id.dockCalcBtn).setOnClickListener {
            rwBody.text = "Deterministic Calculator ready (local-only)."
            rw.visibility = View.VISIBLE
        }
        view.findViewById<Button>(R.id.dockUndoBtn).setOnClickListener {
            val prev = lastCommittedBeforeUndo
            if (prev != null) {
                currentInputConnection?.deleteSurroundingText(prev.length, 0)
                lastCommittedBeforeUndo = null
            }
        }
        view.findViewById<Button>(R.id.dockSwitchImeBtn).setOnClickListener {
            val imm = getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager
            imm.showInputMethodPicker()
        }

        renderKeys()
        return view
    }

    override fun onStartInputView(info: EditorInfo?, restarting: Boolean) {
        super.onStartInputView(info, restarting)
        currentPolicy = FieldPolicyResolver.resolve(info?.inputType ?: 0)
        rootView?.findViewById<TextView>(R.id.policyStatus)?.text = currentPolicy.statusLabel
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

    private fun handleKey(key: String) {
        val ic = currentInputConnection ?: return
        when (key) {
            "⇧" -> {
                shiftOn = !shiftOn
                renderKeys()
            }
            "⌫" -> ic.deleteSurroundingText(1, 0)
            "space" -> {
                ic.commitText(" ", 1)
                lastCommittedBeforeUndo = " "
            }
            "⏎" -> ic.commitText("\n", 1)
            else -> {
                val out = if (shiftOn) key.uppercase() else key
                ic.commitText(out, 1)
                lastCommittedBeforeUndo = out
                if (shiftOn) {
                    shiftOn = false
                    renderKeys()
                }
            }
        }
    }
}
