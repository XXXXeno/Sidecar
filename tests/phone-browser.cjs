// WebKit test of the complete desktop-to-phone flow over an isolated loopback adapter.
const { chromium, webkit, devices } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  { once } = require('node:events')
async function check() {
  const { serve } = await import('../server.js')
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sidecar-link-'))
  const project = path.join(root, 'studio'),
    file = path.join(project, 'main.jsonl'),
    agents = path.join(project, 'main', 'subagents')
  const now = Date.now()
  const log = (filename, rows) =>
    fs.appendFileSync(
      filename,
      rows
        .map(
          ([s, content, user = false]) =>
            JSON.stringify({
              type: user ? 'user' : 'assistant',
              timestamp: new Date(now + s * 1000).toISOString(),
              cwd: 'C:/Work/Studio',
              message: { model: 'claude-sonnet-4-6', content: [content] },
            }) + '\n',
        )
        .join(''),
    )
  const call = (id, name, filename) => ({ type: 'tool_use', id, name, input: { file_path: filename } })
  const ok = (id) => ({ type: 'tool_result', tool_use_id: id, content: 'PRIVATE' })
  fs.mkdirSync(agents, { recursive: true })
  fs.writeFileSync(file, JSON.stringify({ type: 'ai-title', aiTitle: 'Rebuild the studio UI' }) + '\n')
  log(file, [
    [-60, call('a', 'Read', 'preview.html')],
    [-57, ok('a'), true],
    [-52, call('b', 'Edit', 'layout.css')],
    [-49, ok('b'), true],
    [-19, call('c', 'Agent')],
    [-11, call('d', 'Write', 'state.js')],
    [-8, ok('d'), true],
    [-2, call('e', 'Edit', 'theme.css')],
  ])
  log(path.join(agents, 'agent-1.jsonl'), [
    [-24, call('f', 'Read', 'styles.css')],
    [-22, ok('f'), true],
    [-4, call('g', 'Read', 'index.html')],
  ])
  log(path.join(agents, 'agent-2.jsonl'), [
    [-18, call('h', 'Read', 'package.json')],
    [-16, ok('h'), true],
    [-7, { type: 'tool_use', name: 'Bash', input: { command: 'npm test' } }],
  ])
  const server = serve({
    port: 0,
    root,
    phoneOptions: {
      port: 0,
      interfaces: () => [{ label: 'Test Wi-Fi', address: '127.0.0.1', netmask: '255.0.0.0' }],
    },
  })
  await once(server, 'listening')
  const address = 'http://127.0.0.1:' + server.address().port
  const errors = []
  const desktop = await chromium.launch({
    headless: true,
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
  })
  const browser = await webkit.launch({ headless: true })
  const pc = await desktop.newPage({ viewport: { width: 1280, height: 900 } })
  const phone = await browser.newPage({ ...devices['iPhone 15'], deviceScaleFactor: 2 })
  const pause = (ms) => phone.waitForTimeout(ms)
  const capture = async (name, p = phone) => {
    if (process.env.QA) {
      await pause(680)
      const image = await p.screenshot({ type: 'png' })
      await require('sharp')(image)
        .resize(p === phone ? phone.viewportSize().width : 800)
        .jpeg({ quality: 93 })
        .toFile(path.join(process.env.QA, name + '.jpg'))
    }
  }
  const frame = async () => {
    // A blank WebGL compositor layer can pass ordinary DOM visibility checks.
    // Capture only the central part of the room, below the header and labels.
    await pause(640)
    const rect = await phone.locator('#scene').boundingBox()
    const crop = {
      x: Math.floor(rect.width * 0.2),
      y: Math.floor(rect.height * 0.44 + rect.y),
      width: Math.floor(rect.width * 0.6),
      height: Math.floor(rect.height * 0.26),
    }
    const pixels = await phone.screenshot({ type: 'png', scale: 'css', clip: crop })
    assert(pixels.length > 4600, 'The WebKit room failed to composite')
  }
  const tap = (sel) => phone.locator(sel).first().tap()
  const see = (txt) => phone.getByText(txt, { exact: false }).first().waitFor()
  for (const page of [pc, phone]) {
    page.setDefaultTimeout(12000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') console.error('web console', m.text().slice(0, 180))
    })
  }
  try {
    await pc.goto(address + '/#phone')
    await pc.locator('#loading').waitFor({ state: 'hidden' })
    await pc.waitForSelector('#pairStart')
    assert.equal(new URL(pc.url()).hash, '')
    await pc.click('#pairClose')
    await pc.click('#phone')
    await pc.waitForSelector('#pairStart')
    await capture('dialog', pc)
    await pc.click('#pairStart')
    await pc.waitForSelector('#pairCode')
    const state = async () =>
      await (await fetch(address + '/phone', { headers: { 'X-Sidecar': 'office' } })).json()
    const link = await state()
    if (process.env.QA) {
      const pixels = await require('sharp')(await pc.locator('#pairCode').screenshot())
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
      const qr = require(path.join(process.env.QA, 'jsqr/package'))(
        new Uint8ClampedArray(pixels.data),
        pixels.info.width,
        pixels.info.height,
      )
      assert.ok(qr && qr.data === link.qr, 'The rendered QR code could not be decoded')
      console.log('QR code decoded correctly')
    }
    const requests = []
    phone.on('request', (r) => requests.push(r.url()))
    await phone.goto(link.qr)
    await phone.locator('#loading').waitFor({ state: 'hidden' })
    await phone.locator('#mobileSummary').waitFor()
    assert.equal(await phone.evaluate(() => location.hash), '')
    assert.equal((await state()).state, 'paired')
    assert.ok(!requests.some((url) => url.includes('#p=')))
    await pc.getByText('Phone linked').waitFor()
    await frame()
    await capture('phone')
    if (process.env.SIDECAR_IPHONE_CAPTURE)
      await phone.screenshot({ path: process.env.SIDECAR_IPHONE_CAPTURE })
    await capture('linked', pc)
    assert.equal(await phone.locator('#scene').isVisible(), true)
    assert.equal(await phone.locator('.name:visible').count(), 3)
    console.log('WebKit received encrypted session events and rendered all three desks')
    await tap('#nav-recap')
    await phone.locator('#panelBody').getByText('layout.css').waitFor()
    await capture('phone-recap')
    assert.ok(
      await phone.locator('#panelBody').evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
    )
    await phone.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }),
    )
    await tap('[data-do=copy]')
    await phone.locator('#copySheet').waitFor()
    assert.match(await phone.locator('#copySheet textarea').inputValue(), /layout\.css/)
    await tap('#copySheet button')
    await tap('[data-do=mark]')
    await phone.locator('#panelBody').getByText('caught up', { exact: false }).waitFor()
    assert.equal(await phone.evaluate(() => localStorage.getItem('sidecar-reviews')), null)
    await tap('[data-do=undo-review]')
    await tap('.moment.edited')
    await phone.locator('#player').waitFor()
    await tap('#exitReplay')
    await tap('#alerts')
    await phone.locator('#panelBody').getByText('latest session shared', { exact: false }).waitFor()
    assert.equal(await phone.locator('#notifyLevel').count(), 0)
    await capture('phone-alerts')
    await tap('#close')
    await frame()
    console.log('Mobile recap, manual copy, private review storage, replay and alert scope OK')
    await tap('.name')
    await see('Session')
    await frame()
    await capture('worker')
    await tap('#close')
    await tap('#nav-team')
    await capture('members')
    await tap('#close')
    await tap('#nav-cameras')
    await capture('cameras')
    await tap('[data-camera=walk]')
    await phone.locator('#joystick').waitFor()
    await frame()
    const joystick = await phone.locator('#joystick').boundingBox()
    const x = joystick.x + joystick.width * 0.5,
      y = joystick.y + joystick.height * 0.5
    await phone.mouse.move(x, y)
    await phone.mouse.down()
    await phone.mouse.move(x + 29, y - 32, { steps: 4 })
    await pause(420)
    assert.notEqual(await phone.locator('#joystick span').evaluate((e) => e.style.transform), '')
    await phone.mouse.up()
    assert.equal(await phone.locator('#joystick span').evaluate((e) => e.style.transform), '')
    await capture('walk')
    await tap('#nav-office')
    await tap('#replay')
    await tap('#play')
    await capture('mobile-replay')
    await tap('#exitReplay')
    await tap('#settings')
    await capture('prefs')
    await tap('#close')
    await phone.setViewportSize({ width: 375, height: 627 })
    await frame()
    await capture('se')
    await phone.setViewportSize({ width: 320, height: 540 })
    await capture('mini')
    await tap('#nav-recap')
    await capture('mini-recap')
    assert.ok(
      await phone.locator('#panelBody').evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
    )
    await tap('#close')
    await phone.setViewportSize({ width: 844, height: 390 })
    await frame()
    await capture('landscape')
    await tap('#nav-recap')
    await capture('landscape-recap')
    await tap('#close')
    await phone.setViewportSize({ width: 430, height: 860 })
    await frame()
    await capture('pro')
    const testInsets = await phone.addStyleTag({
      content: ':root{--safe-top:59px!important;--safe-bottom:34px!important}',
    })
    await capture('insets')
    const boxes = await phone.evaluate(() => {
      const bounds = (id) => document.querySelector(id).getBoundingClientRect()
      return {
        toolbar: bounds('header').bottom,
        labels: bounds('.name').top,
        footer: innerHeight - bounds('#dock').bottom,
      }
    })
    assert.ok(boxes.labels > boxes.toolbar && boxes.footer >= 33, 'Unsafe iPhone insets')
    await testInsets.evaluate((el) => el.remove())
    console.log('WebKit room frames and safe areas OK')
    await phone.reload()
    await phone.locator('#loading').waitFor({ state: 'hidden' })
    await phone.locator('#mobileSummary').waitFor()
    console.log('Touch controls, replay, rotation, and tab reload OK')
    await phone.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
    )
    await phone.locator('#linkGate').waitFor()
    await phone.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    )
    await phone.locator('#linkGate').waitFor({ state: 'hidden' })
    let blocked = true
    await phone.route('**/state', (route) =>
      blocked ? route.abort('internetdisconnected') : route.continue(),
    )
    await phone.getByText('Connection interrupted').waitFor()
    assert.doesNotMatch(await phone.locator('#mobileSummary').innerText(), /Rebuild the studio/)
    blocked = false
    await tap('#linkGate button')
    await phone.locator('#linkGate').waitFor({ state: 'hidden' })
    await phone.locator('#mobileSummary').getByText('Rebuild the studio UI').waitFor()
    await phone.unroute('**/state')
    console.log('WebKit resume and network recovery OK')
    log(file, [[5, call('new', 'AskUserQuestion')]])
    await phone.locator('#mobileSummary').getByText('Needs input', { exact: false }).waitFor()
    await pc.click('#pairStop')
    await phone.locator('#linkGate').waitFor()
    assert.equal((await state()).state, 'off')
    console.log('Live refresh and desktop revocation OK')
    await pc.waitForSelector('#pairStart')
    await pc.uncheck('#allowNames')
    await pc.click('#pairStart')
    await pc.waitForSelector('#pairCode')
    const masked = await state()
    await phone.goto(masked.qr)
    await phone.locator('#mobileSummary').getByText('Local session').waitFor()
    assert.doesNotMatch(await phone.locator('body').innerText(), /Rebuild the studio|theme.css/)
    await tap('#nav-recap')
    await phone.locator('#panelBody').getByText('Names are hidden', { exact: false }).waitFor()
    assert.doesNotMatch(await phone.locator('body').innerText(), /layout\.css|Rebuild|theme\.css/)
    await tap('#close')
    const other = await browser.newPage({ ...devices['iPhone SE'] })
    try {
      await other.goto(masked.qr)
      await other.getByText('Code expired or already used').waitFor({ timeout: 10000 })
    } finally {
      await other.close()
    }
    await tap('#settings')
    await tap('[data-do=unlink]')
    await phone.getByText('Phone disconnected').waitFor()
    assert.equal(await phone.evaluate(() => sessionStorage.getItem('sidecar-tab')), null)
    await pc.waitForSelector('#pairStart')
    assert.equal((await state()).state, 'off')
    console.log('Hidden names, second device refusal and phone disconnection OK')
    assert.deepEqual(errors, [])
  } catch (error) {
    await capture('failed', phone)
    await capture('failed-desktop', pc)
    console.error(errors)
    throw error
  } finally {
    await browser.close()
    await desktop.close()
    server.close()
    if (path.dirname(root) === os.tmpdir() && path.basename(root).startsWith('sidecar-link-'))
      fs.rmSync(root, { recursive: true, force: true })
  }
}
check().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
