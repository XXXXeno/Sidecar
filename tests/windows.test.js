import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { PassThrough } from 'node:stream'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { desktopHost } from '../windows/host.js'

const project = new URL('../', import.meta.url)
const absent = fileURLToPath(new URL('windows/host.js/no-projects', project))

test('the Windows allowlist contains every browser and monitor asset and no workspace data', () => {
  const files = fs.readFileSync(new URL('windows/files.txt', project), 'utf8').trim().split(/\r?\n/)
  const expected = ['package.json', 'server.js', 'notify.cjs', 'hook-settings.js', 'windows/host.js']
  for (const path of ['monitor', 'public', 'public/vendor']) {
    const dir = new URL(path + '/', project)
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isFile() && /\.(?:js|svg|png|html|css|woff2|txt)$/.test(entry.name))
        expected.push(path + '/' + entry.name)
    }
  }
  assert.deepEqual([...files].sort(), expected.sort())
  assert.ok(files.every((name) => fs.lstatSync(new URL(name, project)).isFile()))
  assert.ok(files.every((name) => !name.startsWith('.') && !name.includes('..')))
})

test('closing the Windows tray pipe stops only the monitor it started', async (t) => {
  const input = new PassThrough()
  const server = desktopHost(input, { root: absent, port: 0 })
  t.after(() => {
    input.destroy()
    server.close()
  })
  await once(server, 'listening')
  const port = server.address().port
  const url = 'http://127.0.0.1:' + port
  const headers = { 'X-Sidecar': 'office' }
  assert.equal((await (await fetch(url + '/phone', { headers })).json()).state, 'off')
  assert.equal((await fetch(url + '/quit', { method: 'POST' })).status, 405)
  const second = new PassThrough()
  const duplicate = desktopHost(second, { root: absent, port })
  const [err] = await once(duplicate, 'error')
  assert.equal(err.code, 'EADDRINUSE')
  assert.ok(second.destroyed)
  assert.equal(await (await fetch(url + '/health')).text(), 'sidecar-office-v1')
  const closed = once(server, 'close')
  input.end()
  await closed
  assert.equal(server.listening, false)
  assert.equal(input.destroyed, true)
})
