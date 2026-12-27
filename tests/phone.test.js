import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { gunzipSync } from 'node:zlib'
import { adapters, localPeer, mobileView } from '../monitor/phone.js'
import { Roster } from '../public/model.js'
import nacl from '../public/vendor/tweetnacl.js'
import { serve } from '../server.js'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'

const fake = { label: 'Loopback test', address: '127.0.0.1', netmask: '255.0.0.0' }
const desk = { 'X-Sidecar': 'office' }
const phone = { 'X-Sidecar': 'phone' }
async function setup(t) {
  let time = Date.now()
  let connections = [fake]
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sidecar-phone-'))
  const project = path.join(root, 'project')
  fs.mkdirSync(project)
  for (const [s, n] of [
    ['main', 0],
    ['older', 4000],
  ])
    fs.writeFileSync(
      path.join(project, s + '.jsonl'),
      JSON.stringify({
        type: 'assistant',
        timestamp: new Date(time - n).toISOString(),
        cwd: 'C:/SecretProject',
        message: {
          content: [
            {
              type: 'tool_use',
              name: 'Edit',
              id: s,
              input: { file_path: 'privatename.js', new_string: 'NEVER_SEND' },
            },
          ],
        },
      }) + '\n',
    )
  const server = serve({
    port: 0,
    root,
    phoneOptions: { port: 0, interfaces: () => connections, clock: () => time },
  })
  await once(server, 'listening')
  t.after(async () => {
    server.close()
    await once(server, 'close')
    if (path.dirname(root) === os.tmpdir() && path.basename(root).startsWith('sidecar-phone-'))
      fs.rmSync(root, { force: true, recursive: true })
  })
  const base = 'http://127.0.0.1:' + server.address().port
  const control = (action, settings = {}) =>
    fetch(
      base + '/phone',
      action
        ? {
            method: 'POST',
            headers: { ...desk, 'Content-Type': 'application/json', Origin: base },
            body: JSON.stringify({ action, address: fake.address, ...settings }),
          }
        : { headers: desk },
    )
  const start = async (opts) => {
    const response = await control('start', opts)
    assert.equal(response.status, 200)
    const { qr } = await response.json()
    const [invite, key] = new URL(qr).hash.slice(3).split('.')
    const url = new URL(qr).origin
    const claim = () =>
      fetch(url + '/claim', { method: 'POST', headers: { ...phone, 'X-Sidecar-Invite': invite } })
    return { url, key, claim }
  }
  return {
    control,
    start,
    base,
    disconnectNetwork: () => {
      connections = []
    },
    advance: (ms) => {
      time += ms
    },
  }
}
test('only private IPv4 adapters are offered, peers must be on the selected subnet', () => {
  const names = adapters({
    Home: [
      '192.168.10.7',
      '172.16.1.2',
      '10.1.0.22',
      '172.32.1.2',
      '127.0.0.1',
      '8.8.8.8',
      '169.254.1.1',
    ].map((address) => ({ family: 'IPv4', address, netmask: '255.255.255.0', internal: false })),
  })
  assert.equal(names.length, 3)
  assert.ok(localPeer('192.168.10.251', names[0]))
  assert.ok(!localPeer('192.168.20.2', names[0]))
  assert.ok(!localPeer('::1', names[0]))
  assert.deepEqual(adapters({}), [])
})
test('a restricted feed removes descriptive text before transfer and retains edit counts', () => {
  const data = {
    sessions: [
      {
        id: 'a',
        title: 'Secret title',
        project: 'Secret folder',
        last: 1,
        workers: [
          {
            id: 'a',
            role: 'Secret role',
            model: 'claude-Secret',
            title: 'Secret assignment',
            events: [
              {
                kind: 'ok',
                tool: 'Edit',
                file: 'Secret.js',
                fileId: 'Secret path identifier',
                t: 1,
                plus: 3,
                subject: 'Secret title',
                tasks: [{ id: 'Secret id', subject: 'Secret task' }],
              },
            ],
          },
        ],
      },
    ],
  }
  const status = mobileView(data, { names: false, all: false })
  assert.doesNotMatch(JSON.stringify(status), /Secret/)
  const model = new Roster().build(status.sessions[0], 1, Infinity, true)
  assert.equal(model.team[0].files.length, 1)
  assert.equal(model.stats.files, 1)
  assert.equal(model.stats.plus, 3)
})
test('only the desktop can start sharing, and the phone endpoint never serves the PC control API', async (t) => {
  const { control, start, base } = await setup(t)
  assert.equal((await (await control()).json()).state, 'off')
  assert.equal((await fetch(base + '/phone')).status, 403)
  assert.equal((await control('start', { address: '0.0.0.0' })).status, 400)
  assert.equal(
    (await fetch(base + '/phone', { method: 'POST', headers: { ...desk, Origin: 'http://example.com' } }))
      .status,
    403,
  )
  const { url } = await start()
  assert.equal((await fetch(url + '/state', { headers: desk })).status, 403)
  assert.equal((await fetch(url + '/state', { headers: phone })).status, 403)
  assert.equal((await fetch(url + '/phone', { headers: desk })).status, 404)
  assert.equal((await fetch(url + '/signal', { method: 'POST', headers: phone })).status, 403)
  assert.equal(
    (await fetch(url + '/claim', { method: 'POST', headers: { ...phone, Origin: 'http://example.com' } }))
      .status,
    403,
  )
  assert.match(await (await fetch(url + '/')).text(), /data-client="phone"/)
  assert.equal((await fetch(url + '/monitor/phone.js')).status, 404)
})
test('a one-use invitation delivers only the newest session and stops when revoked', async (t) => {
  const { control, start } = await setup(t)
  const { url, key, claim } = await start({ names: true })
  const { device } = await (await claim()).json()
  assert.equal((await claim()).status, 403)
  const now = await (await control()).json()
  assert.equal(now.state, 'paired')
  assert.equal(now.qr, undefined)
  const headers = { ...phone, 'X-Sidecar-Device': device, 'X-Sidecar-Zip': 'gzip' }
  const r = await fetch(url + '/state', { headers })
  assert.equal(r.status, 200)
  const packet = Buffer.from(await r.arrayBuffer())
  assert.doesNotMatch(packet.toString(), /SecretProject|privatename|NEVER_SEND/)
  const msg = nacl.secretbox.open(
    packet.subarray(24),
    packet.subarray(0, 24),
    Buffer.from(key, 'base64url'),
  )
  const text = gunzipSync(msg).toString()
  assert.doesNotMatch(text, /NEVER_SEND/)
  assert.match(text, /privatename.js/)
  assert.equal(JSON.parse(text).sessions.length, 1)
  const etag = r.headers.get('etag')
  assert.equal(
    (await fetch(url + '/state', { headers: { ...headers, 'If-None-Match': etag } })).status,
    304,
  )
  const off = await (await control('stop')).json()
  assert.equal(off.state, 'off')
  await assert.rejects(fetch(url + '/state', { headers }))
})
test('unclaimed codes and abandoned phone links expire independently', async (t) => {
  const { control, start, advance } = await setup(t)
  await start()
  advance(301000)
  assert.equal((await (await control()).json()).state, 'off')
  const { claim } = await start()
  assert.equal((await claim()).status, 200)
  advance(901000)
  assert.equal((await (await control()).json()).state, 'off')
})
test('a change of network closes the old link and hides the QR code', async (t) => {
  const { control, start, disconnectNetwork } = await setup(t)
  const { claim } = await start()
  disconnectNetwork()
  assert.deepEqual(await (await control()).json(), { state: 'off', adapters: [] })
  await assert.rejects(claim())
})
test('active phone sharing has a twelve-hour limit even with regular updates', async (t) => {
  const { control, start, advance } = await setup(t)
  const { url, claim } = await start()
  const { device } = await (await claim()).json()
  const headers = { ...phone, 'X-Sidecar-Device': device }
  for (let i = 1; i < 72; i++) {
    advance(10 * 60_000)
    const r = await fetch(url + '/state', { headers })
    assert.equal(r.status, 200)
    await r.arrayBuffer()
  }
  advance(10 * 60_000)
  assert.equal((await (await control()).json()).state, 'off')
  await assert.rejects(fetch(url + '/state', { headers }))
})
test('phone can request disconnection, sharing all sessions is opt-in', async (t) => {
  const { control, start } = await setup(t)
  const { url, key, claim } = await start({ all: true, names: false })
  const { device } = await (await claim()).json()
  const headers = { ...phone, 'X-Sidecar-Device': device }
  const r = await fetch(url + '/state', { headers })
  const packet = Buffer.from(await r.arrayBuffer())
  const data = Buffer.from(
    nacl.secretbox.open(packet.subarray(24), packet.subarray(0, 24), Buffer.from(key, 'base64url')),
  ).toString()
  assert.equal(JSON.parse(data).sessions.length, 2)
  assert.doesNotMatch(data, /SecretProject|privatename|NEVER_SEND/)
  assert.equal((await fetch(url + '/leave', { method: 'POST', headers })).status, 204)
  await new Promise((r) => setImmediate(r))
  assert.equal((await (await control()).json()).state, 'off')
})
