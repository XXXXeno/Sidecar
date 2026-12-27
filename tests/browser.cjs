// Optional integration check. Requires Playwright plus installed Edge or Playwright Chromium.
// Uses temporary synthetic logs, never the user's .claude folder.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  { once } = require('node:events')
async function check() {
  const { serve } = await import('../server.js')
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sidecar-browser-'))
  const project = path.join(root, 'sample'),
    file = path.join(project, 'main.jsonl')
  const agents = path.join(project, 'main', 'subagents')
  const errors = [],
    external = []
  const server = serve({ port: 0, root })
  await once(server, 'listening')
  const address = 'http://127.0.0.1:' + server.address().port
  const browser = await chromium.launch({
    headless: true,
    ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    page.setDefaultTimeout(12000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    page.on('request', (r) => {
      if (!r.url().startsWith(address + '/')) external.push(r.url())
    })
    const wait = (ms) => page.waitForTimeout(ms)
    const click = (sel) => page.locator(sel).first().click()
    const overlay = (txt) => page.locator('#side').getByText(txt, { exact: false }).first().waitFor()
    const see = (txt) => page.locator('#labels').getByText(txt, { exact: false }).first().waitFor()
    const key = (k) => page.keyboard.press(k)
    // Compare actual draws to browser callbacks, without assuming a particular GPU or monitor speed.
    const everyRefresh = async (action) => {
      const missed = await page.evaluate(async () => {
        const gl = document.getElementById('scene').getContext('webgl2')
        const original = gl.drawElements
        let drawn = false,
          skipped = 0
        gl.drawElements = function (...args) {
          drawn = true
          return original.apply(this, args)
        }
        try {
          for (let i = 0; i < 10; i++) {
            drawn = false
            await new Promise(requestAnimationFrame)
            if (!drawn) skipped++
          }
          return skipped
        } finally {
          delete gl.drawElements
        }
      })
      assert.equal(missed, 0, action + ' should draw every browser refresh')
    }
    const stamp = Date.now() - 25000
    const rec = (t, type, fields) => ({
      type,
      timestamp: new Date(stamp + t * 1000).toISOString(),
      cwd: 'C:/Projects/Studio',
      ...fields,
    })
    const call = (t, name, id, input = {}) =>
      rec(t, 'assistant', {
        message: { model: 'claude-sonnet-4-6', content: [{ type: 'tool_use', name, id, input }] },
      })
    const ok = (t, id, is_error = false, toolUseResult = {}) =>
      rec(t, 'user', {
        message: {
          content: [{ type: 'tool_result', tool_use_id: id, is_error, content: 'PRIVATE OUTPUT' }],
        },
        toolUseResult,
      })
    const ask = (t) => rec(t, 'user', { message: { content: 'PRIVATE PROMPT' } })
    const done = (t) =>
      rec(t, 'assistant', {
        message: { content: [{ type: 'text', text: 'PRIVATE REPLY' }], stop_reason: 'end_turn' },
      })
    const append = (f, ...rows) =>
      fs.appendFileSync(f, rows.map((r) => JSON.stringify(r) + '\n').join(''))
    await page.goto(address)
    await page.locator('#loading').waitFor({ state: 'hidden' })
    assert.equal(await page.locator('#scene').isVisible(), true, 'WebGL2 unavailable')
    assert.ok(await page.locator('#banner').isVisible())
    console.log('Empty-state and WebGL OK')
    fs.mkdirSync(agents, { recursive: true })
    append(
      file,
      rec(0, 'ai-title', { aiTitle: 'Build the studio UI' }),
      ask(-475),
      call(-411, 'TodoWrite', 1, {
        todos: [
          { content: 'Fix theme', status: 'completed' },
          { content: 'Add navigation', status: 'in_progress' },
          { content: 'Check layout', status: 'pending' },
        ],
      }),
      ok(-410, 1),
      call(-78, 'Edit', 2, { file_path: 'src/layout.js' }),
      ok(-77, 2, false, { structuredPatch: [{ lines: ['+hello', '+there', '-bye'] }] }),
      call(-63, 'Bash', 3, { command: 'npm test' }),
      ok(-62, 3, true),
      call(-53, 'Bash', 4, { command: 'npm test' }),
      ok(-41, 4),
      call(-10, 'Agent', 5, { description: 'Verify UI' }),
      call(0, 'Edit', 6, { file_path: 'src/theme.css' }),
    )
    for (let i = 1; i <= 5; i++) {
      const f = path.join(agents, 'agent-' + i)
      append(
        f + '.jsonl',
        ask(-218),
        call(-181, 'Read', i + 22, { file_path: 'src/package.json' }),
        ok(-168, i + 22),
        i === 1
          ? call(-2, 'Read', 9, { file_path: 'src/index.html' })
          : i === 2
            ? call(-3, 'Bash', 10, { command: 'npm test' })
            : done(-32 * i),
      )
      fs.writeFileSync(
        f + '.meta.json',
        JSON.stringify({
          agentType: ['', 'Explore', 'general-purpose', 'Plan', 'web-fetch', 'reviewer'][i],
          description: 'Test the studio UI',
        }),
      )
    }
    await see('theme.css')
    await see('Testing')
    await see('Reading')
    assert.equal(await page.locator('.name:visible').count(), 3)
    await wait(1160)
    if (process.env.SIDECAR_CAPTURE) await page.screenshot({ path: process.env.SIDECAR_CAPTURE })
    console.log('Live session detection and worker activity OK')
    await click('.name')
    await overlay('Build the studio UI')
    await overlay('+2')
    await click('#back')
    await overlay('Team · 6')
    await page.locator('.member').last().click()
    await overlay('Test the studio UI')
    await click('#nav-board')
    await overlay('Add navigation')
    await click('#nav-activity')
    await click('[data-filter="Errors"]')
    await overlay('Test command failed')
    await click('#settings')
    await click('#pref-masked')
    await click('#pref-large')
    await click('#nav-activity')
    const text = await page.locator('body').innerText()
    assert.doesNotMatch(text, /PRIVATE|theme\.css|index\.html|layout\.js|Build the studio UI|Verify UI/)
    await click('#settings')
    await click('#pref-masked')
    await click('#pref-large')
    await click('#close')
    console.log('Panels, assignments, change counts and privacy OK')
    await wait(880)
    await page.mouse.move(250, 570)
    await page.mouse.down()
    await page.mouse.move(347, 533, { steps: 6 })
    await everyRefresh('Office drag')
    await page.mouse.up()
    await click('#nav-lounge')
    await page.getByText('On break').first().waitFor()
    await click('#nav-walk')
    await page.keyboard.down('w')
    await wait(420)
    await everyRefresh('Walking')
    await page.keyboard.up('w')
    await page.mouse.move(670, 425)
    await page.mouse.down()
    await page.mouse.move(790, 419, { steps: 3 })
    await page.mouse.up()
    await click('#nav-director')
    await wait(260)
    await key('Escape')
    await key('o')
    await wait(320)
    await key('o')
    await key('h')
    assert.ok(await page.locator('#dock').isHidden())
    await key('h')
    await click('#full')
    await wait(310)
    assert.ok(await page.evaluate(() => !!document.fullscreenElement))
    await click('#full')
    await wait(310)
    await page.setViewportSize({ width: 850, height: 1400 })
    await page.locator('#trail').waitFor()
    await page.setViewportSize({ width: 1280, height: 1024 })
    console.log('Walk, director, lounge, overhead, ambient, full screen and portrait OK')
    await click('#replay')
    await click('#play')
    await click('#step')
    await click('#speed')
    assert.equal(await page.locator('#speed').textContent(), '2×')
    await page.locator('#seek').fill('550')
    await click('#play')
    append(file, ok(8, 6), { ...call(9, 'AskUserQuestion', 'need'), timestamp: new Date().toISOString() })
    await see('Needs input')
    assert.ok(await page.locator('#player').isHidden())
    append(
      file,
      { ...ok(10, 'need'), timestamp: new Date().toISOString() },
      { ...done(11), timestamp: new Date().toISOString() },
    )
    await see('Idle')
    console.log('Replay, automatic return to live, question and completion OK')
    const other = path.join(project, 'second.jsonl')
    append(
      other,
      { ...ask(12), timestamp: new Date().toISOString() },
      rec(13, 'ai-title', { aiTitle: 'Second project' }),
    )
    await page.waitForFunction(() => document.getElementById('select').title.includes('Second project'))
    await click('#select')
    await page.locator('#sessions').getByText('Build the studio UI').click()
    await page.locator('#selection').getByText('Build the studio UI').waitFor()
    await click('#live')
    await page.locator('#selection').getByText('Auto-follow').waitFor()
    assert.deepEqual(errors, [])
    assert.deepEqual(external, [])
    console.log('Session switching and loopback-only page requests OK')
  } finally {
    await browser.close()
    server.close()
    if (path.dirname(root) === os.tmpdir() && path.basename(root).startsWith('sidecar-browser-'))
      fs.rmSync(root, { recursive: true, force: true })
    if (errors.length) console.error(errors)
  }
}
check().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
