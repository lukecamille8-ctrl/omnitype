package com.omnitype.ime

import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.view.inputmethod.InputMethodManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 64, 48, 48)
        }

        val title = TextView(this).apply {
            text = "OmniType — Type. Think. Do."
            textSize = 22f
        }
        val subtitle = TextView(this).apply {
            text = "1. Enable OmniType Keyboard in Android Settings.\n2. Switch your active keyboard to OmniType.\n3. Ordinary typing works 100% offline with zero content telemetry."
            textSize = 14f
            setPadding(0, 24, 0, 32)
        }
        val enableBtn = Button(this).apply {
            text = "Open Keyboard Settings"
            setOnClickListener {
                startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS))
            }
        }
        val switchBtn = Button(this).apply {
            text = "Switch Active Keyboard"
            setOnClickListener {
                val imm = getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager
                imm.showInputMethodPicker()
            }
        }

        root.addView(title)
        root.addView(subtitle)
        root.addView(enableBtn)
        root.addView(switchBtn)
        setContentView(root)
    }
}
