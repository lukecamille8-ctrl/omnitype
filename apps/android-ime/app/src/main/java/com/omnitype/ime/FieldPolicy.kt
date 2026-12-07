package com.omnitype.ime

import android.text.InputType

data class FieldPolicy(
    val isPasswordRestricted: Boolean,
    val isNumeric: Boolean,
    val layoutMode: String,
    val allowCloudAI: Boolean,
    val allowClipboardCapture: Boolean,
    val statusLabel: String
)

object FieldPolicyResolver {
    fun resolve(inputType: Int): FieldPolicy {
        val typeClass = inputType and InputType.TYPE_MASK_CLASS
        val variation = inputType and InputType.TYPE_MASK_VARIATION

        val isPassword = (typeClass == InputType.TYPE_CLASS_TEXT && (
            variation == InputType.TYPE_TEXT_VARIATION_PASSWORD ||
                variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD ||
                variation == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
            )) || (typeClass == InputType.TYPE_CLASS_NUMBER &&
            variation == InputType.TYPE_NUMBER_VARIATION_PASSWORD)

        if (isPassword) {
            return FieldPolicy(
                isPasswordRestricted = true,
                isNumeric = typeClass == InputType.TYPE_CLASS_NUMBER,
                layoutMode = if (typeClass == InputType.TYPE_CLASS_NUMBER) "numeric" else "alpha_secure",
                allowCloudAI = false,
                allowClipboardCapture = false,
                statusLabel = "Restricted: Password Mode (AI & Capture Off)"
            )
        }

        val isNumeric = typeClass == InputType.TYPE_CLASS_NUMBER || typeClass == InputType.TYPE_CLASS_PHONE
        val layoutMode = when {
            isNumeric -> "numeric"
            typeClass == InputType.TYPE_CLASS_TEXT && (
                variation == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS ||
                    variation == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS
                ) -> "email"
            typeClass == InputType.TYPE_CLASS_TEXT && variation == InputType.TYPE_TEXT_VARIATION_URI -> "url"
            else -> "alpha"
        }

        return FieldPolicy(
            isPasswordRestricted = false,
            isNumeric = isNumeric,
            layoutMode = layoutMode,
            allowCloudAI = true,
            allowClipboardCapture = true,
            statusLabel = "Septante v1 • $layoutMode"
        )
    }
}
