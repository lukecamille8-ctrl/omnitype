package com.omnitype.ime

import android.text.InputType
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FieldPolicyTest {
    @Test
    fun passwordFieldEnforcesRestrictedMode() {
        val policy = FieldPolicyResolver.resolve(
            InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        )
        assertTrue(policy.isPasswordRestricted)
        assertFalse(policy.allowCloudAI)
        assertFalse(policy.allowClipboardCapture)
    }

    @Test
    fun plainFieldAllowsLocalFirstFeatures() {
        val policy = FieldPolicyResolver.resolve(InputType.TYPE_CLASS_TEXT)
        assertFalse(policy.isPasswordRestricted)
        assertTrue(policy.allowCloudAI)
        assertTrue(policy.allowClipboardCapture)
    }
}
