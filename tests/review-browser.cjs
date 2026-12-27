// Real UI test with synthetic records and a fake system notification service.
// No OS permission prompts, clipboard access or real Claude data are needed.
const { chromium } = require('playwright')
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const { once } = require('node:events')

async function check() {
  const { serve } = await import('../server.js')
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sidecar-review-'))
  const project = path.join(root, 'sample'),
    first = path.join(project, 'one.jsonl'),
    second = path.join(project, 'two.jsonl')
  fs.mkdirSync(project)
  const server = serve({ port: 0, root })
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  let browser, page
  const errors = []
  const capture = async (name) => {
    if (!process.env.QA) return
    await page.waitForTimeout(830)
    await page.screenshot({ path: path.join(process.env.QA, name + '.png') })
  }
  const base = Date.now() - 71000
  const log = (f, ...rows) => fs.appendFileSync(f, rows.map((r) => JSON.stringify(r) + '\n').join(''))
  const row = (t, type, content, more = {}) => ({
    timestamp: new Date(t > 1000000 ? t : base + t * 1000).toISOString(),
    type,
    cwd: 'C:/Projects/Studio',
    message: { content },
    ...more,
  })
  const call = (t, name, id, input = {}) => row(t, 'assistant', [{ type: 'tool_use', name, id, input }])
  const result = (t, id, failed = false, lines = []) =>
    row(
      t,
      'user',
      [{ type: 'tool_result', tool_use_id: id, is_error: failed, content: 'HIDDEN OUTPUT' }],
      { toolUseResult: { structuredPatch: [{ lines }] } },
    )
  const ask = (t) => row(t, 'user', 'HIDDEN QUESTION')
  const title = (aiTitle) => ({ type: 'ai-title', aiTitle })
  const done = (t) =>
    row(t, 'assistant', null, {
      message: { content: [{ type: 'text', text: 'HIDDEN ANSWER' }], stop_reason: 'end_turn' },
    })
  try {
    browser = await chromium.launch({
      headless: true,
      ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
    })
    page = await browser.newPage({ viewport: { width: 1400, height: 870 } })
    page.setDefaultTimeout(12000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => {
      if (!r.url().startsWith(url + '/')) errors.push('Non-local request')
    })
    await page.addInitScript(() => {
      window.notices = []
      window.screenRequests = []
      Object.defineProperty(navigator, 'wakeLock', {
        value: {
          request: async (type) => {
            const lock = new EventTarget()
            lock.release = async () => {
              lock.released = true
              lock.dispatchEvent(new Event('release'))
            }
            window.screenRequests.push({ type, lock })
            return lock
          },
        },
      })
      window.askCount = 0
      window.Notification = class {
        static permission = 'default'
        static async requestPermission() {
          window.askCount++
          return (this.permission = 'granted')
        }
        constructor(title, options) {
          window.notices.push({ title, options })
        }
        close() {}
      }
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (s) => {
            window.copied = s
          },
        },
      })
      localStorage.setItem('sidecar-preferences', JSON.stringify({ time: 'night', reduced: true }))
    })
    const click = (q) => page.locator(q).first().click()
    const see = (s) => page.locator('#panelBody').getByText(s, { exact: false }).first().waitFor()
    const text = (q) => page.locator(q).innerText()
    const waitSelector = (q) => page.locator(q).first().waitFor()
    await page.goto(url)
    await page.locator('#loading').waitFor({ state: 'hidden' })
    await click('#settings')
    assert.equal(await page.inputValue('#screenTime'), '0')
    assert.equal(await page.evaluate(() => window.screenRequests.length), 0)
    await page.selectOption('#screenTime', '60')
    await waitSelector('#settings.awake')
    await see('Screen awake until')
    assert.equal(await page.evaluate(() => window.screenRequests[0].type), 'screen')
    assert.doesNotMatch(
      await page.evaluate(() => localStorage.getItem('sidecar-preferences')),
      /screenTime/,
    )
    await click('#close')
    await click('#settings')
    assert.equal(await page.inputValue('#screenTime'), '60')
    await page.selectOption('#screenTime', '0')
    assert.equal(await page.evaluate(() => window.screenRequests[0].lock.released), true)
    await click('#close')
    console.log('Screen timer is opt-in, window-only and cancellable')
    await click('#tryDemo')
    await waitSelector('body.demo #player')
    await click('#play')
    await capture('demo')
    await click('#nav-recap')
    await see('Gallery.tsx')
    assert.equal(await page.locator('[data-do=mark]').count(), 0)
    assert.equal(await page.evaluate(() => window.notices.length), 0)
    assert.equal(
      (await (await fetch(url + '/state', { headers: { 'X-Sidecar': 'office' } })).json()).sessions
        .length,
      0,
    )
    const agents = path.join(project, 'one', 'subagents')
    fs.mkdirSync(agents, { recursive: true })
    log(
      first,
      title('Build a photo gallery'),
      ...Array.from({ length: 112 }, (_, i) =>
        call(i - 115, 'Read', 'past-' + i, { file_path: 'tests/archive-' + i + '.ts' }),
      ),
      ask(0),
      call(1, 'Edit', '1', { file_path: 'src/Gallery.tsx' }),
      result(8, '1', false, ['+a', '+b', '-remove']),
      call(10, 'Bash', '2', { command: 'npm test' }),
      result(18, '2', true),
      call(19, 'Write', '3', { file_path: 'src/Chips.tsx' }),
      result(22, '3', false, ['+a', '+b', '+c']),
      call(24, 'Edit', '4', { file_path: 'src/theme.css' }),
      result(26, '4', false, ['+a', '+b', '+c', '-d']),
      call(28, 'Bash', '5', { command: 'npm test' }),
      result(37, '5'),
      call(41, 'Bash', '6', { command: 'npm run build' }),
      result(45, '6'),
      call(60, 'Agent', '7'),
      call(Date.now(), 'Edit', '8', { file_path: 'src/layout.tsx' }),
    )
    log(
      path.join(agents, 'agent-a.jsonl'),
      ask(30),
      call(59, 'Read', 'search', { file_path: 'src/index.html' }),
    )
    log(path.join(agents, 'agent-b.jsonl'), ask(37), call(58, 'Bash', 'tests', { command: 'npm test' }))
    await page.locator('#player').waitFor({ state: 'hidden' })
    await see('Tests · Latest succeeded')
    await see('1 succeeded · 1 failed')
    await see('Build · Latest succeeded')
    if (process.env.QA) {
      await page.locator('#banner').waitFor({ state: 'hidden' })
      await page.mouse.move(20, 125)
    }
    await capture('recap')
    await click('[data-do=copy]')
    const copied = await page.evaluate(() => window.copied)
    assert.match(copied, /3 edits · 3 files · 1 failure/)
    assert.doesNotMatch(copied, /HIDDEN|src|C:|npm/i)
    await click('.moment.fail')
    await waitSelector('#player')
    assert.equal(await page.locator('#play').evaluate((b) => b.innerHTML.includes('M6 4v16')), true)
    await click('#nav-recap')
    await see('Tests · Latest failed')
    assert.doesNotMatch(await text('#panelBody'), /theme.css/)
    await click('#exitReplay')
    await see('Build · Latest succeeded')
    console.log('Demo isolation, first live event, test outcomes, replay jump and clipboard summary OK')
    await click('[data-do=mark]')
    await see('caught up')
    const reviewed = await page.evaluate(() => localStorage.getItem('sidecar-reviews'))
    assert.doesNotMatch(reviewed, /gallery|src|theme|layout|Studio/i)
    await click('[data-do=undo-review]')
    await see('Gallery.tsx')
    await click('[data-do=mark]')
    await page.reload()
    await page.locator('#loading').waitFor({ state: 'hidden' })
    await page.keyboard.press('r')
    await see('caught up')
    log(first, result(Date.now(), '8', false, ['+compact', '-large']))
    await see('layout.tsx')
    assert.doesNotMatch(await text('#panelBody'), /theme.css|Gallery.tsx/)
    assert.equal(await text('#nav-recap b'), '1')
    await click('[data-scope=recent]')
    await see('theme.css')
    await click('[data-scope=since]')
    await capture('since')
    await click('#close')
    await page.keyboard.press('n')
    await waitSelector('#notifyLevel')
    assert.equal(await page.evaluate(() => window.askCount), 0)
    await page.selectOption('#notifyLevel', 'all')
    await page.waitForFunction(() => window.askCount === 1)
    await click('#close')
    console.log('Review, undo, saved boundary, new event counter and opt-in alerts OK')
    await click('#select')
    await page.locator('#sessionRows').getByText('Build a photo gallery').click()
    log(
      second,
      title('Polish keyboard shortcuts'),
      ask(Date.now()),
      call(Date.now() + 1, 'AskUserQuestion', 'choice'),
    )
    await waitSelector('#alerts.waiting')
    assert.match(await text('#selection'), /photo gallery/)
    assert.equal(await text('#alerts b'), '1')
    await click('#alerts')
    await see('Polish keyboard shortcuts')
    await capture('inbox')
    const feed = await page.evaluate(() => window.notices)
    assert.equal(feed.length, 1)
    assert.doesNotMatch(JSON.stringify(feed), /Polish|keyboard|gallery|Studio|HIDDEN/)
    await click('[data-jump][data-status=alert]')
    await see('Check Claude Code for a prompt.')
    assert.match(await text('#selection'), /Polish/)
    await click('#close')
    log(second, result(Date.now(), 'choice'), done(Date.now() + 1))
    await page.waitForFunction(
      () => !document.querySelector('#alerts.waiting') && window.notices.length === 2,
    )
    await click('#select')
    await page.fill('#findSession', 'photo')
    assert.equal(await page.locator('#sessionRows button').count(), 1)
    await click('#sessionRows button')
    await page.keyboard.press('/')
    await waitSelector('#activityQuery')
    assert.equal(await page.locator('#panelBody .moment').count(), 100)
    await click('[data-do=more]')
    assert.ok((await page.locator('#panelBody .moment').count()) > 100)
    await page.fill('#activityQuery', 'Archive-0.ts read')
    await see('archive-0.ts')
    assert.equal(await page.locator('#panelBody .moment').count(), 1)
    await page.fill('#activityQuery', 'test failed')
    await see('Test command failed')
    assert.equal(await page.locator('#panelBody .moment').count(), 1)
    await capture('search')
    await click('#panelBody .moment')
    await waitSelector('#player')
    const stoppedAt = await text('#playTime')
    log(second, call(Date.now(), 'AskUserQuestion', 'away'))
    await waitSelector('#alerts.waiting')
    assert.equal(await page.locator('#live.fresh').count(), 0)
    await waitSelector('#player')
    log(first, call(Date.now(), 'Read', 'look', { file_path: 'fresh.html' }))
    await waitSelector('#live.fresh')
    assert.equal(await text('#playTime'), stoppedAt)
    await click('#exitReplay')
    await click('#nav-activity')
    await see('fresh.html')
    await click('#close')
    assert.equal(await page.locator('#live.fresh').count(), 0)
    console.log('Paused replay holds position during live activity and respects pinned sessions')
    await click('.name')
    await click('[data-do=person-events]')
    assert.equal(await page.inputValue('#activityQuery'), 'Claude')
    await click('#settings')
    await click('#pref-masked')
    await click('#close')
    await click('#nav-recap')
    await click('[data-scope=recent]')
    await click('[data-do=copy]')
    assert.doesNotMatch(
      await page.evaluate(() => window.copied),
      /Gallery|Studio|\.css|\.tsx|HIDDEN (OUTPUT|ANSWER|QUESTION)/i,
    )
    assert.doesNotMatch(await text('body'), /Gallery|Studio|\.css|\.tsx|HIDDEN (OUTPUT|ANSWER|QUESTION)/i)
    await click('#close')
    await click('#select')
    await page.fill('#findSession', 'photo')
    await page.locator('#sessionRows').getByText('No matching sessions.').waitFor()
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#sessions').isHidden(), true)
    await page.keyboard.press('/')
    await page.fill('#activityQuery', 'archive')
    await see('No matching events')
    assert.deepEqual(errors, [])
    console.log('Alerts across pinned sessions, status updates, private notifications and search OK')
  } catch (e) {
    if (page && !page.isClosed()) await capture('review-failed')
    console.error(errors)
    throw e
  } finally {
    await browser?.close()
    server.close()
    if (path.dirname(root) === os.tmpdir() && path.basename(root).startsWith('sidecar-review-'))
      fs.rmSync(root, { recursive: true, force: true })
  }
}
check().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
