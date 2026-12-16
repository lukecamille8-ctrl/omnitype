# OmniType encrypted snapshot relay

This self-hosted Node 24 service stores versioned encrypted snapshot envelopes. It never receives a recovery key and cannot decrypt snapshot contents. Each account uses its own bearer token. The default listener binds to loopback; expose it only behind HTTPS and your own protected deployment boundary.

## Run locally (PowerShell)

```powershell
$env:SYNC_ACCOUNTS_JSON = '{"replace-with-a-random-token-at-least-32-characters":"luke"}'
$env:SYNC_ALLOWED_ORIGIN = 'http://localhost:4173'
$env:SYNC_DATA_DIR = '.\sync-data'
$env:SYNC_PORT = '4180'
node apps/sync-server/server.mjs
```

`SYNC_ACCOUNTS_JSON` maps long random bearer tokens to simple account IDs. Keep it in a secret manager or environment configuration, never in Git. The service accepts browser requests only from the one exact `SYNC_ALLOWED_ORIGIN`; command-line requests without an Origin are allowed. Put a deployed instance behind HTTPS. Local HTTP is accepted by the browser client only for loopback.

The relay supports `GET`, conditional `PUT`, and conditional `DELETE` at `/v1/snapshot`. `If-None-Match: *` creates the first snapshot; later writes and deletion require the current `ETag`. Conflicts return HTTP 412. It stores one opaque snapshot per account and atomically replaces files. The browser client handles a stale-write conflict by decrypting both copies locally, merging records by ID and timestamp, showing the conflict count, and requiring confirmation before upload. The browser’s optional scheduler is session-only; the relay itself does not schedule sync, merge device state, manage identity, recover lost keys, or host a public marketplace.

## Client crypto

`core/ts/src/e2ee_sync.mjs` generates a random 256-bit recovery key and encrypts JSON snapshots with AES-256-GCM. HKDF-SHA-256 derives an account-scoped key; the account ID is authenticated additional data. Keep the recovery key separately from the bearer token. Losing it makes that account's remote snapshot unreadable. Upload/download/delete helpers require the bearer token and enforce HTTPS outside loopback.

## Sandbox Skills runtime

`core/ts/src/skill_governance.mjs` verifies Ed25519 publisher signatures over a canonical manifest plus the module SHA-256 digest and rejects revoked or unknown publisher keys. After verification, `core/ts/src/wasm_skills_node.mjs` runs the locally approved module in a disposable Node worker. The ABI and restrictions are documented in that module: no imports (including WASI), no host/network/filesystem access, bounded memory and I/O, and a wall-clock timeout. Marketplace discovery, review, and key distribution remain deployment work.
