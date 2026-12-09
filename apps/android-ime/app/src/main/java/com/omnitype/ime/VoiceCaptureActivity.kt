package com.omnitype.ime

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Locale

/** User-started, on-device-only dictation. Audio/transcript are never saved by this screen. */
class VoiceCaptureActivity : Activity() {
    private lateinit var state: TextView
    private lateinit var waveform: TextView
    private lateinit var transcript: TextView
    private lateinit var modeButton: Button
    private lateinit var pauseButton: Button
    private lateinit var stopButton: Button
    private lateinit var insertButton: Button
    private var recognizer: SpeechRecognizer? = null
    private var paused = false
    private var listening = false
    private var finalTranscript = ""
    private var commandMode = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildUi()
        if (Build.VERSION.SDK_INT < 31) {
            showUnavailable("On-device speech recognition requires Android 12 or newer.")
        } else if (!SpeechRecognizer.isOnDeviceRecognitionAvailable(this)) {
            showUnavailable("This device has no on-device speech recognizer installed. Audio was not recorded.")
        } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            state.text = "Microphone access is used only after you grant permission."
            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQUEST_AUDIO)
        } else {
            startRecognition()
        }
    }

    private fun buildUi() {
        val page = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(36, 32, 36, 28)
            setBackgroundColor(0xFF101827.toInt())
        }
        page.addView(TextView(this).apply {
            text = "OmniType Voice"
            textSize = 24f
            setTextColor(0xFFF7F8FA.toInt())
        }, fullWidth())
        page.addView(TextView(this).apply {
            text = "DICTATION · ON DEVICE"
            textSize = 12f
            setPadding(0, 12, 0, 20)
            setTextColor(0xFF79D5AE.toInt())
        }, fullWidth())
        state = TextView(this).apply {
            text = "Preparing microphone…"
            textSize = 15f
            setTextColor(0xFFE6EAF0.toInt())
        }
        page.addView(state, fullWidth())
        modeButton = Button(this).apply {
            text = "Mode: Dictation · tap to switch to Commands"
            setOnClickListener {
                commandMode = !commandMode
                text = if (commandMode) "Mode: Commands · tap to switch to Dictation" else "Mode: Dictation · tap to switch to Commands"
                insertButton.text = if (commandMode) "Run recognized command" else "Insert transcript"
            }
        }
        page.addView(modeButton, fullWidth())
        waveform = TextView(this).apply {
            text = "············"
            textSize = 24f
            gravity = Gravity.CENTER
            setPadding(0, 20, 0, 16)
            setTextColor(0xFF69D5A5.toInt())
        }
        page.addView(waveform, fullWidth())
        transcript = TextView(this).apply {
            text = "Your live transcript will appear here."
            textSize = 17f
            minHeight = 110
            setTextColor(0xFFF7F8FA.toInt())
        }
        page.addView(transcript, fullWidth())
        page.addView(TextView(this).apply {
            text = "Audio is sent only to Android’s on-device recognizer. Nothing is saved. Review the transcript before inserting it."
            textSize = 12f
            setPadding(0, 18, 0, 20)
            setTextColor(0xFFB4BECD.toInt())
        }, fullWidth())

        val controls = LinearLayout(this).apply { gravity = Gravity.CENTER }
        pauseButton = Button(this).apply {
            text = "Pause"
            setOnClickListener { if (paused) startRecognition() else pauseRecognition() }
        }
        insertButton = Button(this).apply {
            text = "Insert transcript"
            isEnabled = false
            setOnClickListener { insertTranscript() }
        }
        controls.addView(pauseButton)
        controls.addView(insertButton)
        page.addView(controls, fullWidth())
        stopButton = Button(this).apply {
            text = "Stop & review"
            setOnClickListener {
                if (listening) {
                    state.text = "Stopping microphone and finishing transcript…"
                    isEnabled = false
                    recognizer?.stopListening()
                }
            }
        }
        page.addView(stopButton, fullWidth())
        page.addView(Button(this).apply {
            text = "Cancel"
            setOnClickListener { cancelAndClose() }
        }, fullWidth())
        setContentView(page)
    }

    private fun fullWidth() = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)

    private fun startRecognition() {
        if (Build.VERSION.SDK_INT < 31 || checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return
        if (!SpeechRecognizer.isOnDeviceRecognitionAvailable(this)) {
            showUnavailable("On-device recognition is unavailable. Audio was not recorded.")
            return
        }
        destroyRecognizer()
        try {
            recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(this).also { speech ->
                speech.setRecognitionListener(listener)
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
                    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                }
                paused = false
                listening = true
                state.text = "Listening… speak naturally."
                pauseButton.text = "Pause"
                stopButton.isEnabled = true
                waveform.text = "● · ● · ● · ● · ●"
                speech.startListening(intent)
            }
        } catch (_: Exception) {
            listening = false
            showUnavailable("Could not start the on-device recognizer. Check that a language pack is installed.")
        }
    }

    private val listener = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) { state.text = "Listening… speak naturally." }
        override fun onBeginningOfSpeech() { waveform.text = "● ● ● ● ● ● ● ●" }
        override fun onRmsChanged(rmsdB: Float) {
            val count = (rmsdB.toInt() + 2).coerceIn(1, 8)
            waveform.text = "● ".repeat(count) + "· ".repeat(8 - count)
        }
        override fun onBufferReceived(buffer: ByteArray?) = Unit
        override fun onEndOfSpeech() { listening = false; stopButton.isEnabled = false; state.text = "Finishing transcript…" }
        override fun onError(error: Int) {
            listening = false
            stopButton.isEnabled = false
            destroyRecognizer()
            if (paused || isFinishing) return
            state.text = when (error) {
                SpeechRecognizer.ERROR_NO_MATCH -> "No speech recognized. Tap Resume to try again."
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission is required for dictation."
                SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> "The on-device language pack is unavailable."
                else -> "Recognition stopped (error $error). Tap Resume to try again."
            }
            pauseButton.text = "Resume"
            paused = true
        }
        override fun onResults(results: Bundle?) {
            val choices = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty()
            finalTranscript = choices.firstOrNull().orEmpty()
            updateTranscript(finalTranscript, true)
            listening = false
            stopButton.isEnabled = false
            destroyRecognizer()
            state.text = if (finalTranscript.isBlank()) "No speech recognized." else "Review, then choose Insert transcript."
            pauseButton.text = "Resume"
            paused = true
        }
        override fun onPartialResults(partialResults: Bundle?) {
            val partial = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
            if (partial.isNotBlank()) updateTranscript(partial, false)
        }
        override fun onEvent(eventType: Int, params: Bundle?) = Unit
    }

    private fun updateTranscript(value: String, isFinal: Boolean) {
        if (isFinal) finalTranscript = value
        transcript.text = value.ifBlank { "No speech recognized." }
        insertButton.isEnabled = finalTranscript.isNotBlank()
    }

    private fun pauseRecognition() {
        paused = true
        listening = false
        stopButton.isEnabled = false
        recognizer?.cancel()
        destroyRecognizer()
        state.text = "Paused. Resume when you’re ready."
        pauseButton.text = "Resume"
        waveform.text = "············"
    }

    private fun insertTranscript() {
        val value = finalTranscript.trim()
        if (value.isBlank()) return
        sendBroadcast(Intent("$packageName.action.INSERT_VOICE_TRANSCRIPT")
            .setPackage(packageName)
            .putExtra(EXTRA_TRANSCRIPT, value)
            .putExtra(EXTRA_MODE, if (commandMode) MODE_COMMANDS else MODE_DICTATION))
        finish()
    }

    private fun cancelAndClose() {
        recognizer?.cancel()
        finish()
    }

    private fun destroyRecognizer() {
        recognizer?.setRecognitionListener(null)
        recognizer?.destroy()
        recognizer = null
    }

    private fun showUnavailable(message: String) {
        state.text = message
        pauseButton.isEnabled = false
        stopButton.isEnabled = false
        waveform.text = ""
    }

    @Deprecated("Deprecated in Android API; retained for compatibility with minSdk 26")
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != REQUEST_AUDIO) return
        if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) startRecognition()
        else showUnavailable("Microphone permission was denied. Voice input remains off.")
    }

    override fun onDestroy() {
        listening = false
        destroyRecognizer()
        super.onDestroy()
    }

    companion object {
        const val EXTRA_TRANSCRIPT = "com.omnitype.ime.EXTRA_TRANSCRIPT"
        const val EXTRA_MODE = "com.omnitype.ime.EXTRA_MODE"
        const val MODE_DICTATION = "dictation"
        const val MODE_COMMANDS = "commands"
        private const val REQUEST_AUDIO = 401
    }
}
