/**
 * Septante v1 Context Engine — Field Type & Security Policy (Section 2.8 & 20.2)
 * Enforces password/secure field restricted mode across all 12 platform input types.
 */

export const FIELD_TYPES = [
  'plain',
  'email',
  'url',
  'search',
  'numeric',
  'decimal',
  'phone',
  'password',
  'code',
  'math',
  'long_form',
  'chat',
];

export function getFieldPolicy(fieldType = 'plain') {
  const normalized = FIELD_TYPES.includes(fieldType) ? fieldType : 'plain';
  if (normalized === 'password') {
    return {
      fieldType: 'password',
      restrictedMode: true,
      allowCloudAI: false,
      allowTranslation: false,
      allowClipboardCapture: false,
      allowPersonalization: false,
      allowTelemetry: false,
      recommendedLayout: 'alpha_secure',
      reason: 'Password/secure field detected: cloud AI, translation, clipboard capture, and personalization are disabled.',
    };
  }

  const layoutMap = {
    numeric: 'numeric',
    decimal: 'decimal',
    phone: 'phone',
    email: 'email',
    url: 'url',
    code: 'code',
    math: 'math',
  };

  return {
    fieldType: normalized,
    restrictedMode: false,
    allowCloudAI: true,
    allowTranslation: true,
    allowClipboardCapture: true,
    allowPersonalization: true,
    allowTelemetry: true,
    recommendedLayout: layoutMap[normalized] || 'alpha',
    reason: null,
  };
}
