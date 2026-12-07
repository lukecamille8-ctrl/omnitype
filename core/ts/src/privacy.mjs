/**
 * OmniType Privacy Engine & Telemetry Scrubber (Section 20)
 */

const FORBIDDEN_KEYS = new Set([
  'rawText', 'raw_text', 'prompt', 'selection', 'selectedText', 'clipboardBody',
  'clipboard_body', 'audio', 'screenshot', 'password', 'body', 'content',
]);

export function scrubTelemetry(event) {
  const scrubbed = {};
  for (const [key, val] of Object.entries(event || {})) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    if (typeof val === 'string' && val.length > 120) continue;
    scrubbed[key] = val;
  }
  scrubbed.scrubbed_at = new Date().toISOString();
  return scrubbed;
}

export class PrivacyDashboardState {
  constructor() {
    this.mode = 'offline_local'; // 'offline_local' | 'private' | 'cloud_assisted'
    this.telemetryOptIn = false;
    this.lastExternalOperation = null;
    this.networkPermissions = {
      webSearch: false,
      cloudTranslation: false,
      cloudAI: false,
      e2eeSync: false,
    };
  }

  recordExternalOperation(provider, purpose) {
    this.lastExternalOperation = {
      provider,
      purpose,
      timestamp: new Date().toISOString(),
    };
  }
}
