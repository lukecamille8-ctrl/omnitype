import { validateSkillManifest } from './skills.mjs';

const encoder = new TextEncoder();

function bytesToBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function base64UrlToBytes(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) throw new TypeError('Invalid base64url value.');
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

function canonicalize(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalize(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

/** The exact bytes publishers sign: sorted manifest JSON plus the module digest. */
export function canonicalSkillPayload(manifest, moduleSha256) {
  return encoder.encode(canonicalize({ manifest, moduleSha256 }));
}

async function digestHex(bytes, crypto) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Verify a signed Skill package before allowing it into the local WASM sandbox.
 * Trusted publisher keys are supplied by the host app; revoked keys always fail.
 * Ed25519 public keys are raw 32-byte base64url values.
 */
export async function verifySignedSkillPackage({ manifest, moduleBytes, keyId, signature, trustedPublisherKeys, revokedKeyIds = [], cryptoImpl = globalThis.crypto }) {
  const validation = validateSkillManifest(manifest);
  if (!validation.valid) return { trusted: false, reason: `Invalid manifest: ${validation.errors.join('; ')}` };
  if (!keyId || !signature || !trustedPublisherKeys?.[keyId]) return { trusted: false, reason: 'Publisher key is not trusted.' };
  if (revokedKeyIds.includes(keyId)) return { trusted: false, reason: 'Publisher key has been revoked.' };
  if (!cryptoImpl?.subtle) throw new Error('Web Crypto is required to verify Skill signatures.');
  const bytes = moduleBytes instanceof Uint8Array ? moduleBytes : new Uint8Array(moduleBytes || []);
  const moduleSha256 = await digestHex(bytes, cryptoImpl);
  const publicKeyBytes = base64UrlToBytes(trustedPublisherKeys[keyId]);
  const signatureBytes = base64UrlToBytes(signature);
  if (publicKeyBytes.byteLength !== 32 || signatureBytes.byteLength !== 64) return { trusted: false, reason: 'Publisher key or signature has an invalid length.' };
  try {
    const publicKey = await cryptoImpl.subtle.importKey('raw', publicKeyBytes, { name: 'Ed25519' }, false, ['verify']);
    const valid = await cryptoImpl.subtle.verify({ name: 'Ed25519' }, publicKey, signatureBytes, canonicalSkillPayload(manifest, moduleSha256));
    return valid ? { trusted: true, keyId, moduleSha256 } : { trusted: false, reason: 'Signature verification failed.' };
  } catch {
    return { trusted: false, reason: 'Signature verification is unavailable or failed.' };
  }
}
