import { createHash } from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { verifySignedSkillPackage } from './skill_governance.mjs';

const WORKER_SOURCE = String.raw`
const { parentPort, workerData } = require('node:worker_threads');
try {
  const module = new WebAssembly.Module(workerData.bytes);
  const imports = WebAssembly.Module.imports(module);
  if (imports.length) throw new Error('Third-party Skills may not import host, WASI, filesystem, network, clock, or system capabilities.');
  const instance = new WebAssembly.Instance(module, {});
  const e = instance.exports;
  if (!(e.memory instanceof WebAssembly.Memory) || typeof e.alloc !== 'function' || typeof e.run !== 'function' || typeof e.output_ptr !== 'function' || typeof e.output_len !== 'function') {
    throw new Error('Module must export memory, alloc, run, output_ptr, and output_len.');
  }
  if (e.memory.buffer.byteLength > workerData.maxMemoryBytes) throw new Error('Module memory exceeds the approved limit.');
  const input = new TextEncoder().encode(workerData.input);
  const pointer = e.alloc(input.byteLength);
  if (!Number.isInteger(pointer) || pointer < 0 || pointer + input.byteLength > e.memory.buffer.byteLength) throw new Error('Module returned an invalid input buffer.');
  new Uint8Array(e.memory.buffer, pointer, input.byteLength).set(input);
  const status = e.run(pointer, input.byteLength);
  if (status !== 0) throw new Error('Skill returned an error status.');
  if (e.memory.buffer.byteLength > workerData.maxMemoryBytes) throw new Error('Module grew memory beyond the approved limit.');
  const outPointer = e.output_ptr();
  const outLength = e.output_len();
  if (!Number.isInteger(outPointer) || !Number.isInteger(outLength) || outPointer < 0 || outLength < 0 || outLength > workerData.maxOutputBytes || outPointer + outLength > e.memory.buffer.byteLength) throw new Error('Module returned an invalid or oversized output buffer.');
  const output = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(e.memory.buffer, outPointer, outLength));
  parentPort.postMessage({ ok: true, output });
} catch (error) {
  parentPort.postMessage({ ok: false, error: String(error?.message || 'Skill execution failed.').slice(0, 300) });
}
`;

function readU32(bytes, cursor) {
  let value = 0;
  let shift = 0;
  for (let count = 0; count < 5; count++) {
    if (cursor.offset >= bytes.length) throw new TypeError('Truncated WebAssembly binary.');
    const byte = bytes[cursor.offset++];
    value |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return value >>> 0;
    shift += 7;
  }
  throw new TypeError('Invalid WebAssembly LEB128 integer.');
}

function readMemoryLimits(bytes, maxMemoryPages) {
  if (bytes.length < 8 || bytes[0] !== 0 || bytes[1] !== 0x61 || bytes[2] !== 0x73 || bytes[3] !== 0x6d) throw new TypeError('Invalid WebAssembly module.');
  const cursor = { offset: 8 };
  let memories = null;
  while (cursor.offset < bytes.length) {
    const id = bytes[cursor.offset++];
    const size = readU32(bytes, cursor);
    const end = cursor.offset + size;
    if (end > bytes.length) throw new TypeError('Truncated WebAssembly section.');
    if (id === 5) {
      const sectionCursor = { offset: cursor.offset };
      const count = readU32(bytes, sectionCursor);
      if (count !== 1) throw new TypeError('A Skill must declare exactly one bounded memory.');
      const flags = readU32(bytes, sectionCursor);
      if (flags !== 1) throw new TypeError('Skill memory must declare a maximum and may not use shared or memory64 mode.');
      const minimum = readU32(bytes, sectionCursor);
      const maximum = readU32(bytes, sectionCursor);
      if (minimum > maximum || maximum > maxMemoryPages || sectionCursor.offset !== end) throw new RangeError('Skill memory limits exceed the approved sandbox limit.');
      memories = { minimum, maximum };
    }
    cursor.offset = end;
  }
  if (!memories) throw new TypeError('Skill must declare a bounded linear memory.');
  return memories;
}

/**
 * Execute a user-approved, no-import WebAssembly Skill in a disposable worker.
 * ABI: exports memory, alloc(i32)->i32, run(ptr,len)->i32, output_ptr()->i32, output_len()->i32.
 * No WASI or host imports are available; a timeout terminates runaway code.
 */
export async function executeWasmSkill({ moduleBytes, input, approvedSha256, timeoutMs = 1000, maxMemoryPages = 256, maxOutputBytes = 65536 }) {
  const bytes = moduleBytes instanceof Uint8Array ? moduleBytes : new Uint8Array(moduleBytes || []);
  if (!bytes.byteLength || bytes.byteLength > 4 * 1024 * 1024) throw new RangeError('Skill module must be between 1 byte and 4 MiB.');
  if (typeof input !== 'string' || new TextEncoder().encode(input).byteLength > 65536) throw new RangeError('Skill input must be text of at most 64 KiB.');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 50 || timeoutMs > 5000) throw new RangeError('Skill timeout must be between 50 and 5000 ms.');
  if (!Number.isInteger(maxMemoryPages) || maxMemoryPages < 1 || maxMemoryPages > 1024) throw new RangeError('Skill memory cap must be between 1 and 1024 pages.');
  if (!Number.isInteger(maxOutputBytes) || maxOutputBytes < 1 || maxOutputBytes > 1024 * 1024) throw new RangeError('Skill output cap must be between 1 byte and 1 MiB.');
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (typeof approvedSha256 !== 'string' || approvedSha256.toLowerCase() !== digest) throw new Error('This Skill module has not been approved by its SHA-256 digest.');
  readMemoryLimits(bytes, maxMemoryPages);

  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER_SOURCE, {
      eval: true,
      resourceLimits: { maxOldGenerationSizeMb: 32, maxYoungGenerationSizeMb: 8, stackSizeMb: 2 },
      workerData: { bytes, input, maxMemoryBytes: maxMemoryPages * 65536, maxOutputBytes },
    });
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      callback(value);
    };
    const timer = setTimeout(() => finish(reject, new Error('Skill exceeded its execution time limit.')), timeoutMs);
    worker.once('message', (message) => {
      if (message.ok) finish(resolve, { status: 'completed', output: message.output, sha256: digest });
      else finish(reject, new Error(message.error));
    });
    worker.once('error', (error) => finish(reject, new Error(`Skill worker failed: ${error.message}`)));
    worker.once('exit', (code) => {
      if (!settled && code !== 0) finish(reject, new Error(`Skill worker exited with code ${code}.`));
    });
  });
}

/**
 * Verify publisher governance and execute the package through the same sandbox.
 * Callers cannot accidentally approve an unsigned module by using this entrypoint.
 */
export async function executeSignedWasmSkill({ manifest, moduleBytes, keyId, signature, trustedPublisherKeys, revokedKeyIds = [], cryptoImpl = globalThis.crypto, ...limits }) {
  const verification = await verifySignedSkillPackage({ manifest, moduleBytes, keyId, signature, trustedPublisherKeys, revokedKeyIds, cryptoImpl });
  if (!verification.trusted) throw new Error(`Signed Skill package rejected: ${verification.reason}`);
  const result = await executeWasmSkill({ moduleBytes, approvedSha256: verification.moduleSha256, ...limits });
  return { ...result, signed: true, publisherKeyId: verification.keyId, manifestId: manifest.id };
}
