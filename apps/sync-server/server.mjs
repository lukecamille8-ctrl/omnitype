import http from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_ENVELOPE_BYTES = 4 * 1024 * 1024 + 16 * 1024;

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function validEnvelope(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && value.format === 'omnitype.e2ee.snapshot'
    && value.version === 1
    && value.algorithm === 'AES-256-GCM+HKDF-SHA-256'
    && typeof value.salt === 'string' && /^[A-Za-z0-9_-]{22}$/.test(value.salt)
    && typeof value.iv === 'string' && /^[A-Za-z0-9_-]{16}$/.test(value.iv)
    && typeof value.ciphertext === 'string' && /^[A-Za-z0-9_-]+$/.test(value.ciphertext);
}

function accountForToken(token, accounts) {
  if (!token) return null;
  const presented = createHash('sha256').update(token).digest();
  for (const [configuredToken, accountId] of Object.entries(accounts)) {
    const expected = createHash('sha256').update(configuredToken).digest();
    if (timingSafeEqual(presented, expected)) return accountId;
  }
  return null;
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_ENVELOPE_BYTES) throw Object.assign(new Error('Request body too large.'), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function json(res, status, value, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(JSON.stringify(value));
}

/** Create an opaque-ciphertext relay. Configure distinct bearer tokens per account. */
export function createSyncServer({ dataDir, accounts, allowedOrigin = null }) {
  if (!dataDir) throw new TypeError('dataDir is required.');
  if (!accounts || typeof accounts !== 'object' || !Object.keys(accounts).length) throw new TypeError('At least one token-to-account mapping is required.');
  for (const [token, accountId] of Object.entries(accounts)) {
    if (token.length < 32 || !/^[A-Za-z0-9._:@-]{1,128}$/.test(accountId)) throw new TypeError('Sync tokens must be 32+ characters and account IDs must be simple identifiers.');
  }
  let mutationQueue = Promise.resolve();
  const serializeMutation = (operation) => {
    const result = mutationQueue.then(operation, operation);
    mutationQueue = result.catch(() => {});
    return result;
  };

  return http.createServer(async (req, res) => {
    try {
      const origin = req.headers.origin;
      if (origin) {
        if (origin !== allowedOrigin) return json(res, 403, { error: 'Origin is not allowed.' });
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, If-Match, If-None-Match');
        res.setHeader('Access-Control-Expose-Headers', 'ETag');
        res.setHeader('Vary', 'Origin');
      }
      if (req.method === 'OPTIONS') {
        if (!origin) return json(res, 400, { error: 'Origin is required for preflight.' });
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        return res.end();
      }
      const accountId = accountForToken((req.headers.authorization || '').replace(/^Bearer\s+/i, ''), accounts);
      if (!accountId) return json(res, 401, { error: 'Unauthorized' });
      const url = new URL(req.url || '/', 'http://sync.local');
      if (url.pathname !== '/v1/snapshot') return json(res, 404, { error: 'Not found' });
      await mkdir(dataDir, { recursive: true });
      const file = path.join(dataDir, `${digest(accountId)}.json`);

      if (req.method === 'GET') {
        let raw;
        try { raw = await readFile(file); } catch (error) {
          if (error.code === 'ENOENT') return json(res, 404, { error: 'No snapshot' });
          throw error;
        }
        const etag = `"${digest(raw)}"`;
        if (req.headers['if-none-match'] === etag) {
          res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-store' });
          return res.end();
        }
        return json(res, 200, JSON.parse(raw), { ETag: etag });
      }

      if (req.method === 'PUT') {
        return serializeMutation(async () => {
          let current = null;
          try { current = await readFile(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
          const currentEtag = current ? `"${digest(current)}"` : null;
          const match = req.headers['if-match'];
          const createOnly = req.headers['if-none-match'] === '*';
          if (!match && !createOnly) return json(res, 428, { error: 'Precondition required: send If-Match or If-None-Match: *.' });
          if ((createOnly && current) || (match && match !== currentEtag)) return json(res, 412, { error: 'Snapshot changed; fetch the latest version before retrying.' }, currentEtag ? { ETag: currentEtag } : {});

          const text = await readBody(req);
          let envelope;
          try { envelope = JSON.parse(text); } catch { return json(res, 400, { error: 'Body must be valid JSON.' }); }
          if (!validEnvelope(envelope)) return json(res, 400, { error: 'Body must be an OmniType encrypted snapshot envelope.' });
          const bytes = Buffer.from(JSON.stringify(envelope));
          const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
          await writeFile(temporary, bytes, { mode: 0o600, flag: 'wx' });
          await rename(temporary, file);
          return json(res, 200, { saved: true }, { ETag: `"${digest(bytes)}"` });
        });
      }

      if (req.method === 'DELETE') {
        return serializeMutation(async () => {
          let current;
          try { current = await readFile(file); } catch (error) {
            if (error.code === 'ENOENT') return json(res, 404, { error: 'No snapshot' });
            throw error;
          }
          const currentEtag = `"${digest(current)}"`;
          if (req.headers['if-match'] !== currentEtag) return json(res, 412, { error: 'Snapshot changed; fetch the latest version before deleting.' }, { ETag: currentEtag });
          await rm(file);
          return json(res, 200, { deleted: true });
        });
      }

      res.setHeader('Allow', 'GET, PUT, DELETE');
      return json(res, 405, { error: 'Method not allowed' });
    } catch (error) {
      return json(res, error.status || 500, { error: error.status ? error.message : 'Internal server error' });
    }
  });
}

function loadAccounts() {
  try {
    const value = JSON.parse(process.env.SYNC_ACCOUNTS_JSON || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('must be an object');
    return value;
  } catch (error) {
    throw new Error(`SYNC_ACCOUNTS_JSON must be a JSON object mapping 32+ character tokens to account IDs: ${error.message}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const accounts = loadAccounts();
  const dataDir = process.env.SYNC_DATA_DIR || path.resolve('sync-data');
  const port = Number(process.env.SYNC_PORT || 4180);
  const server = createSyncServer({ dataDir, accounts, allowedOrigin: process.env.SYNC_ALLOWED_ORIGIN || null });
  server.listen(port, '127.0.0.1', () => console.log(`OmniType encrypted sync relay listening on 127.0.0.1:${port}; it stores ciphertext only.`));
}
