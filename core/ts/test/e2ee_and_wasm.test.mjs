import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createSyncServer } from '../../../apps/sync-server/server.mjs';
import { createRecoveryBackup, decryptSyncSnapshot, downloadEncryptedSnapshot, encryptSyncSnapshot, generateRecoveryKey, mergeSyncSnapshots, restoreRecoveryKeyFromBackup, uploadEncryptedSnapshot, deleteEncryptedSnapshot } from '../src/e2ee_sync.mjs';
import { executeSignedWasmSkill, executeWasmSkill } from '../src/wasm_skills_node.mjs';
import { canonicalSkillPayload, verifySignedSkillPackage } from '../src/skill_governance.mjs';
import { generateKeyPairSync, sign } from 'node:crypto';

const u32 = (value) => {
  const bytes = [];
  let n = value >>> 0;
  do {
    let byte = n & 0x7f;
    n >>>= 7;
    if (n) byte |= 0x80;
    bytes.push(byte);
  } while (n);
  return bytes;
};
const vector = (values) => [...u32(values.length), ...values.flat()];
const section = (id, bytes) => [id, ...u32(bytes.length), ...bytes];
const wasmName = (value) => { const bytes = [...new TextEncoder().encode(value)]; return [...u32(bytes.length), ...bytes]; };

function tinyWasmSkill() {
  const i32 = 0x7f;
  const type = [
    [0x60, 1, i32, 1, i32],
    [0x60, 2, i32, i32, 1, i32],
    [0x60, 0, 1, i32],
    [0x60, 0, 1, i32],
  ];
  const types = section(1, vector(type));
  const functions = section(3, [4, 0, 1, 2, 3]);
  const memory = section(5, [1, 1, 1, 1]); // one memory, min 1 page, max 1 page
  const exports = section(7, vector([
    [...wasmName('memory'), 2, 0],
    [...wasmName('alloc'), 0, 0],
    [...wasmName('run'), 0, 1],
    [...wasmName('output_ptr'), 0, 2],
    [...wasmName('output_len'), 0, 3],
  ]));
  const bodies = [
    [0, 0x41, 0, 0x0b],          // alloc -> 0 (does not overlap the output data)
    [0, 0x41, 0, 0x0b],          // run -> success
    [0, 0x41, 0x80, 0x02, 0x0b], // output_ptr -> 256
    [0, 0x41, 2, 0x0b],          // output_len -> 2
  ];
  const code = section(10, vector(bodies.map((body) => [...u32(body.length), ...body])));
  const data = section(11, [1, 0, 0x41, 0x80, 0x02, 0x0b, 2, 0x6f, 0x6b]); // "ok" at 256
  return new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...types, ...functions, ...memory, ...exports, ...code, ...data]);
}

test('E2EE sync encrypts client-side, scopes ciphertext to account, and blocks lost-update races', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'omnitype-e2ee-'));
  const token = 't'.repeat(48);
  const server = createSyncServer({ dataDir: directory, accounts: { [token]: 'luke' }, allowedOrigin: 'http://localhost:4174' });
  server.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await rm(directory, { recursive: true, force: true });
  });
  const endpoint = `http://127.0.0.1:${server.address().port}`;
  const recoveryKey = generateRecoveryKey();
  const snapshot = { draft: 'private user text', clips: [{ content: 'personal clip' }] };
  const envelope = await encryptSyncSnapshot(snapshot, recoveryKey, 'luke');

  assert.equal(JSON.stringify(envelope).includes('private user text'), false);
  assert.deepEqual(await decryptSyncSnapshot(envelope, recoveryKey, 'luke'), snapshot);
  await assert.rejects(decryptSyncSnapshot(envelope, recoveryKey, 'another-account'), /Unable to decrypt/);

  const uploaded = await uploadEncryptedSnapshot({ endpoint, token, envelope });
  assert.equal(uploaded.status, 'uploaded');
  const remote = await downloadEncryptedSnapshot({ endpoint, token });
  assert.equal(remote.status, 'downloaded');
  assert.deepEqual(await decryptSyncSnapshot(remote.envelope, recoveryKey, 'luke'), snapshot);
  assert.equal((await uploadEncryptedSnapshot({ endpoint, token, envelope })).status, 'conflict');

  const files = await readdir(directory);
  const stored = await readFile(path.join(directory, files[0]), 'utf8');
  assert.equal(stored.includes('private user text'), false);
  assert.equal(stored.includes('personal clip'), false);
  const denied = await fetch(`${endpoint}/v1/snapshot`, { headers: { Authorization: 'Bearer wrong-token' } });
  assert.equal(denied.status, 401);

  assert.equal((await deleteEncryptedSnapshot({ endpoint, token, etag: remote.etag })).status, 'deleted');
  assert.equal((await downloadEncryptedSnapshot({ endpoint, token })).status, 'empty');
});

test('WebAssembly Skills require a user-approved digest and run without imports', async () => {
  const moduleBytes = tinyWasmSkill();
  const approvedSha256 = createHash('sha256').update(moduleBytes).digest('hex');
  const result = await executeWasmSkill({ moduleBytes, input: 'local input', approvedSha256 });
  assert.equal(result.status, 'completed');
  assert.equal(result.output, 'ok');
  assert.equal(result.sha256, approvedSha256);
  await assert.rejects(executeWasmSkill({ moduleBytes, input: 'local input', approvedSha256: '0'.repeat(64) }), /not been approved/);
});

test('Recovery backup encrypts the key locally and restores only with the passphrase', async () => {
  const recoveryKey = generateRecoveryKey();
  const backup = await createRecoveryBackup(recoveryKey, 'correct horse battery staple');
  assert.equal(backup.format, 'omnitype.recovery-backup');
  assert.equal(JSON.stringify(backup).includes(recoveryKey), false);
  assert.equal(await restoreRecoveryKeyFromBackup(backup, 'correct horse battery staple'), recoveryKey);
  await assert.rejects(restoreRecoveryKeyFromBackup(backup, 'wrong passphrase'), /Unable to restore/);
  await assert.rejects(createRecoveryBackup(recoveryKey, 'short'), /12/);
});

test('Encrypted sync merge unions records and reports same-timestamp conflicts', () => {
  const local = {
    format: 'omnitype.user-snapshot', version: 1, hostDraft: 'local draft', activeDiscussionIndex: 0,
    clips: [{ clip_id: 'clip-a', content: 'local', updated_at: '2026-12-16T10:00:00.000Z' }],
    discussions: [], notes: [], flashcards: [], tasks: [{ task_id: 'task-local', action: 'local task', updated_at: '2026-12-16T10:00:00.000Z' }], customSkills: [],
  };
  const remote = {
    format: 'omnitype.user-snapshot', version: 1, hostDraft: 'remote draft', activeDiscussionIndex: 0,
    clips: [
      { clip_id: 'clip-a', content: 'remote', updated_at: '2026-12-16T10:00:00.000Z' },
      { clip_id: 'clip-b', content: 'remote-only', updated_at: '2026-12-16T11:00:00.000Z' },
    ],
    discussions: [], notes: [], flashcards: [], tasks: [{ task_id: 'task-remote', action: 'remote task', updated_at: '2026-12-16T11:00:00.000Z' }], customSkills: [],
  };
  const result = mergeSyncSnapshots(local, remote);
  assert.equal(result.snapshot.hostDraft, 'local draft');
  assert.deepEqual(result.snapshot.clips.map((clip) => clip.clip_id), ['clip-b', 'clip-a']);
  assert.equal(result.snapshot.clips.find((clip) => clip.clip_id === 'clip-a').content, 'local');
  assert.equal(result.conflicts.length, 1);
  assert.equal(result.conflicts[0].resolution, 'local');
  assert.deepEqual(result.snapshot.tasks.map((task) => task.task_id), ['task-remote', 'task-local']);
});

test('Signed Skills verify publisher identity and reject revoked or tampered packages', async () => {
  const manifest = {
    id: 'signed.test', name: 'Signed Test', version: '1.0.0', description: 'Test Skill', author: 'Publisher', license: 'MIT',
    input_types: ['sentence'], output_type: 'text', permissions: ['text.transform'], local_only: true, steps: [{ action: 'PROOFREAD' }],
  };
  const moduleBytes = tinyWasmSkill();
  const moduleSha256 = createHash('sha256').update(moduleBytes).digest('hex');
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const publicKeyBytes = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
  const toB64 = (bytes) => Buffer.from(bytes).toString('base64url');
  const signature = sign(null, canonicalSkillPayload(manifest, moduleSha256), privateKey);
  const valid = await verifySignedSkillPackage({
    manifest, moduleBytes, keyId: 'publisher-1', signature: toB64(signature),
    trustedPublisherKeys: { 'publisher-1': toB64(publicKeyBytes) },
  });
  assert.equal(valid.trusted, true);
  const revoked = await verifySignedSkillPackage({
    manifest, moduleBytes, keyId: 'publisher-1', signature: toB64(signature),
    trustedPublisherKeys: { 'publisher-1': toB64(publicKeyBytes) }, revokedKeyIds: ['publisher-1'],
  });
  assert.equal(revoked.trusted, false);
  const tampered = await verifySignedSkillPackage({
    manifest: { ...manifest, name: 'Tampered' }, moduleBytes, keyId: 'publisher-1', signature: toB64(signature),
    trustedPublisherKeys: { 'publisher-1': toB64(publicKeyBytes) },
  });
  assert.equal(tampered.trusted, false);
});

test('Signed Skill execution requires publisher verification before sandbox execution', async () => {
  const manifest = {
    id: 'signed.exec', name: 'Signed Exec', version: '1.0.0', description: 'Signed executable Skill', author: 'Publisher', license: 'MIT',
    input_types: ['sentence'], output_type: 'text', permissions: [], local_only: true, steps: [{ action: 'WASM' }],
  };
  const moduleBytes = tinyWasmSkill();
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const toB64 = (bytes) => Buffer.from(bytes).toString('base64url');
  const moduleSha256 = createHash('sha256').update(moduleBytes).digest('hex');
  const signature = sign(null, canonicalSkillPayload(manifest, moduleSha256), privateKey);
  const result = await executeSignedWasmSkill({
    manifest, moduleBytes, keyId: 'publisher-1', signature: toB64(signature),
    trustedPublisherKeys: { 'publisher-1': toB64(publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)) }, input: 'local input',
  });
  assert.equal(result.output, 'ok');
  assert.equal(result.signed, true);
  await assert.rejects(executeSignedWasmSkill({ manifest: { ...manifest, name: 'tampered' }, moduleBytes, keyId: 'publisher-1', signature: toB64(signature), trustedPublisherKeys: { 'publisher-1': toB64(publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)) }, input: 'local input' }), /rejected/);
});
