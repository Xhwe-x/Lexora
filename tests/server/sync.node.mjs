import test from 'node:test'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createServer, loadConfig, startServer, stopServer } from '../../server/index.mjs'
import { createSyncStore, validateSyncPayload } from '../../server/store.mjs'

test('sync configuration, payload validation and file store use versioned isolated state', async () => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'lexora-sync-'))
  try {
    const config = loadConfig({ SYNC_TOKEN: 'secret-token', SYNC_DATA_DIR: dataDir, SYNC_PORT: '0' })
    assert.equal(config.syncToken, 'secret-token')
    assert.equal(config.dataDir, dataDir)
    assert.equal(loadConfig({ SYNC_TOKEN: ' ', SYNC_DATA_DIR: dataDir }).syncToken, null)

    const payload = { version: 1, data: { theme: 'quiet', words: ['ability'], activeSession: { pendingFeedback: { itemId: 'typing:ability', evidence: { assists: ['length'], independent: false, revealed: false } } } } }
    assert.deepEqual(validateSyncPayload(payload), payload)
    assert.throws(() => validateSyncPayload({ version: 2, data: {} }), error => error?.status === 400)
    assert.throws(() => validateSyncPayload({ version: 1, data: {}, state: {} }), error => error?.status === 400)
    assert.throws(() => validateSyncPayload({ version: 1, data: [] }), error => error?.status === 400)

    const store = createSyncStore({ dataDir })
    assert.equal(await store.read('alice'), null)
    await store.write('alice', payload)
    assert.deepEqual(await store.read('alice'), payload)
    await store.remove('alice')
    assert.equal(await store.read('alice'), null)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('HTTP sync fails closed without a token and binds a bearer token to one namespace', async () => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'lexora-sync-http-'))
  let noTokenServer
  let authServer
  try {
    noTokenServer = await startServer({ host: '127.0.0.1', port: 0, dataDir, syncToken: null, allowedOrigins: [] })
    const noTokenAddress = noTokenServer.address()
    const noTokenResponse = await fetch(`http://127.0.0.1:${noTokenAddress.port}/api/sync/state`, {
      headers: { 'X-Lexora-User-ID': 'alice' }
    })
    assert.equal(noTokenResponse.status, 503)
    await stopServer(noTokenServer)
    noTokenServer = undefined

    authServer = await startServer({ host: '127.0.0.1', port: 0, dataDir, syncToken: 'secret-token', allowedOrigins: [] })
    const authAddress = authServer.address()
    const baseUrl = `http://127.0.0.1:${authAddress.port}/api/sync/state`
    const wrongToken = await fetch(baseUrl, {
      headers: { Authorization: 'Bearer wrong-token', 'X-Lexora-User-ID': 'alice' }
    })
    assert.equal(wrongToken.status, 401)

    const alicePayload = { version: 1, data: { owner: 'alice', nested: { optional: true, list: [{ key: 'value' }] } } }
    const aliceWrite = await fetch(baseUrl, {
      method: 'PUT',
      headers: { Authorization: 'Bearer secret-token', 'Content-Type': 'application/json', 'X-Lexora-User-ID': 'alice' },
      body: JSON.stringify(alicePayload)
    })
    assert.equal(aliceWrite.status, 200)

    const roundTrip = await fetch(baseUrl, {
      headers: { Authorization: 'Bearer secret-token', 'X-Lexora-User-ID': 'alice' }
    })
    assert.equal(roundTrip.status, 200)
    assert.deepEqual(await roundTrip.json(), alicePayload)

    const changedHeader = await fetch(baseUrl, {
      headers: { Authorization: 'Bearer secret-token', 'X-Lexora-User-ID': 'bob' }
    })
    if (changedHeader.status === 200) {
      assert.deepEqual(await changedHeader.json(), alicePayload)
    } else {
      assert.ok([401, 403].includes(changedHeader.status))
    }
  } finally {
    await Promise.all([
      noTokenServer ? stopServer(noTokenServer) : Promise.resolve(),
      authServer ? stopServer(authServer) : Promise.resolve()
    ])
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('createServer exposes a configured HTTP server without starting it', () => {
  const server = createServer({ host: '127.0.0.1', port: 0, syncToken: null, allowedOrigins: [] })
  assert.equal(server.listening, false)
  assert.equal(server.lexoraConfig.syncToken, null)
  server.close()
})

const fixtureToken = 'lexora-concurrency-test-only'
const stateOf = (value) => ({ version: 1, data: { value } })
const etagOf = (payload) => '"' + createHash('sha256').update(JSON.stringify(payload)).digest('hex') + '"'

async function cleanupTestDir(dataDir) {
  const root = path.resolve(os.tmpdir())
  const target = path.resolve(dataDir)
  assert.equal(path.dirname(target), root)
  assert.match(path.basename(target), /^lexora-b3-/)
  await rm(target, { recursive: true, force: true })
}

async function useSyncServer(action) {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'lexora-b3-http-'))
  let server
  try {
    server = await startServer({ env: {}, host: '127.0.0.1', port: 0, dataDir, syncToken: fixtureToken })
    const endpoint = `http://127.0.0.1:${server.address().port}/api/sync/state`
    const request = (method, payload, headers = {}) => fetch(endpoint, {
      method,
      headers: {
        Authorization: 'Bearer ' + fixtureToken,
        ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers
      },
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) })
    })
    await action({ request, dataDir })
  } finally {
    await stopServer(server)
    await cleanupTestDir(dataDir)
  }
}

test('a primitive sync state cannot replace the stored object', () => useSyncServer(async ({ request }) => {
  const original = stateOf('keep')
  assert.equal((await request('PUT', original)).status, 200)
  for (const field of ['data', 'state']) {
    for (const value of ['x', 123, true]) {
      const result = await request('PUT', { version: 1, [field]: value })
      assert.equal(result.status, 400, field + ' ' + typeof value)
    }
  }
  const saved = await request('GET')
  assert.equal(saved.headers.get('etag'), etagOf(original))
  assert.deepEqual(await saved.json(), original)
}))

test('GET and PUT expose a strong content tag; first-upload protection preserves the saved state', () => useSyncServer(async ({ request }) => {
  const payload = stateOf('initial')
  const initial = await request('PUT', payload, { 'If-None-Match': '*' })
  assert.equal(initial.status, 200)
  assert.equal(initial.headers.get('etag'), etagOf(payload))
  const duplicate = await request('PUT', stateOf('replacement'), { 'If-None-Match': '*' })
  assert.equal(duplicate.status, 412)
  assert.equal(duplicate.headers.get('etag'), etagOf(payload))
  const result = await request('GET')
  assert.equal(result.headers.get('etag'), etagOf(payload))
  assert.deepEqual(await result.json(), payload)
}))

test('conditional write accepts a matching strong tag in a list, rejects stale and invalid conditions', () => useSyncServer(async ({ request }) => {
  const initial = stateOf('v1')
  await request('PUT', initial)
  const tag = etagOf(initial)
  const invalid = [
    { 'If-Match': 'W/' + tag },
    { 'If-Match': 'missing-quotes' },
    { 'If-Match': tag + ',' },
    { 'If-Match': tag + tag },
    { 'If-Match': '"comma,allowed", *' },
    { 'If-Match': '"' + 'x'.repeat(4096) + '"' },
    { 'If-Match': tag, 'If-None-Match': '*' },
    { 'If-None-Match': tag }
  ]
  for (const headers of invalid) {
    assert.equal((await request('PUT', stateOf('invalid'), headers)).status, 400, JSON.stringify(headers).slice(0, 140))
  }
  const next = stateOf('updated')
  const landed = await request('PUT', next, { 'If-Match': '"not,the-current-tag", ' + tag })
  assert.equal(landed.status, 200)
  assert.equal(landed.headers.get('etag'), etagOf(next))
  const stale = await request('PUT', stateOf('stale'), { 'If-Match': tag })
  assert.equal(stale.status, 412)
  assert.equal(stale.headers.get('etag'), etagOf(next))
  assert.equal((await request('PUT', next, { 'If-Match': '*' })).status, 200)
}))

test('same-tag concurrent writes yield one success and one conflict without overwriting the winner', () => useSyncServer(async ({ request, dataDir }) => {
  const initial = stateOf('v1')
  await request('PUT', initial)
  const updates = [stateOf('client-one'), stateOf('client-two')]
  const results = await Promise.all(updates.map(payload => request('PUT', payload, { 'If-Match': etagOf(initial) })))
  assert.deepEqual(results.map(r => r.status).sort(), [200, 412])
  const winner = updates[results.findIndex(r => r.status === 200)]
  assert.equal(results.find(r => r.status === 412).headers.get('etag'), etagOf(winner))
  assert.deepEqual(await (await request('GET')).json(), winner)
  assert.ok((await readdir(dataDir)).every(name => !name.endsWith('.tmp')))
}))

test('write and delete serialize with the same tag and legacy unconditional delete remains idempotent', () => useSyncServer(async ({ request }) => {
  const initial = stateOf('v1')
  const next = stateOf('v2')
  const condition = { 'If-Match': etagOf(initial) }
  await request('PUT', initial)
  const [put, del] = await Promise.all([request('PUT', next, condition), request('DELETE', undefined, condition)])
  if (put.status === 200) {
    assert.equal(del.status, 412)
    assert.equal(del.headers.get('etag'), etagOf(next))
    assert.deepEqual(await (await request('GET')).json(), next)
  } else {
    assert.equal(del.status, 204)
    assert.equal(put.status, 412)
    assert.equal(put.headers.get('etag'), null)
    assert.equal((await request('GET')).status, 404)
  }
  assert.equal((await request('DELETE')).status, 204)
  const missingConditional = await request('DELETE', undefined, { 'If-Match': '*' })
  assert.equal(missingConditional.status, 412)
  assert.equal(missingConditional.headers.get('etag'), null)
}))

test('12 ordinary concurrent requests leave a complete state and no temporary files', () => useSyncServer(async ({ request, dataDir }) => {
  const payloads = Array.from({ length: 12 }, (_, i) => stateOf(i))
  const responses = await Promise.all(payloads.map(payload => request('PUT', payload)))
  assert.deepEqual(responses.map(r => r.status), Array(12).fill(200))
  const result = await request('GET')
  const payload = await result.json()
  assert.deepEqual(payload, payloads[payload.data.value])
  assert.equal(result.headers.get('etag'), etagOf(payload))
  assert.equal((await readdir(dataDir)).length, 1)
}))

test('Vite preview origins can preflight conditional requests and read JavaScript-visible tags', () => useSyncServer(async ({ request }) => {
  for (const origin of ['http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:5173', 'http://127.0.0.1:5173']) {
    const cors = await request('OPTIONS', undefined, {
      Origin: origin,
      'Access-Control-Request-Method': 'PUT',
      'Access-Control-Request-Headers': 'authorization, content-type, if-match, if-none-match'
    })
    assert.equal(cors.status, 204)
    assert.equal(cors.headers.get('access-control-allow-origin'), origin)
    assert.match(cors.headers.get('access-control-allow-headers') ?? '', /\bIf-Match\b/i)
    assert.match(cors.headers.get('access-control-allow-headers') ?? '', /\bIf-None-Match\b/i)
    const put = await request('PUT', stateOf('from preview'), { Origin: origin })
    assert.equal(put.status, 200)
    assert.match(put.headers.get('access-control-expose-headers') ?? '', /\bETag\b/i)
    const conflict = await request('PUT', stateOf('stale'), { Origin: origin, 'If-Match': '"old"' })
    assert.equal(conflict.status, 412)
    assert.equal(conflict.headers.get('access-control-allow-origin'), origin)
    assert.match(conflict.headers.get('access-control-expose-headers') ?? '', /\bETag\b/i)
    assert.equal(conflict.headers.get('etag'), put.headers.get('etag'))
  }
}))

test('compact byte boundary persists exact bytes and historically pretty files retain content tags', async () => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'lexora-b3-store-'))
  try {
    const payload = stateOf('内容'.repeat(10))
    const compact = JSON.stringify(payload)
    const maxBytes = Buffer.byteLength(compact, 'utf8')
    const store = createSyncStore({ dataDir, maxBytes })
    await store.write('new', payload)
    assert.equal(await readFile(path.join(dataDir, 'new.json'), 'utf8'), compact)
    assert.deepEqual(await store.read('new'), payload)
    await assert.rejects(store.write('new', stateOf(payload.data.value + '1')), error => error.status === 413)
    const legacy = createSyncStore({ dataDir })
    await writeFile(path.join(dataDir, 'historical.json'), JSON.stringify(payload, null, 2) + '\n')
    assert.deepEqual(await legacy.readWithMeta('historical'), { payload, etag: etagOf(payload) })
  } finally {
    await cleanupTestDir(dataDir)
  }
})

test('failed precondition does not poison its namespace or an independent one', async () => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'lexora-b3-isolated-'))
  try {
    const store = createSyncStore({ dataDir })
    const a = stateOf('A')
    const b = stateOf('B')
    const outcomes = await Promise.allSettled([
      store.write('alpha', a, { ifMatch: '*' }),
      store.write('beta', b, { ifNoneMatch: '*' }),
      store.write('alpha', a, { ifNoneMatch: '*' }),
      store.readWithMeta('alpha')
    ])
    assert.equal(outcomes[0].status, 'rejected')
    assert.equal(outcomes[0].reason.status, 412)
    assert.equal(outcomes[0].reason.currentEtag, null)
    assert.ok(outcomes.slice(1).every(result => result.status === 'fulfilled'))
    assert.deepEqual(outcomes[3].value, { payload: a, etag: etagOf(a) })
    assert.deepEqual(await store.read('beta'), b)
    assert.deepEqual((await readdir(dataDir)).sort(), ['alpha.json', 'beta.json'])
  } finally {
    await cleanupTestDir(dataDir)
  }
})
