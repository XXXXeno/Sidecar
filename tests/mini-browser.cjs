// Exercise a second window without reading the user's Claude logs.
const { chromium } = require('playwright')
const { once } = require('node:events')
const path = require('node:path'),
  fs = require('node:fs'),
  os = require('node:os'),
  assert = require('node:assert/strict')
async function test() {
  const { serve } = await import('../server.js')
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sidecar-compact-'))
  const project = path.join(root, 'studio')
  fs.mkdirSync(project)
  const filename = path.join(project, 'session.jsonl')
  const call = (name, file) => ({
    type: 'assistant',
    timestamp: new Date().toISOString(),
    message: { content: [{ type: 'tool_use', id: name, name, input: { file_path: file } }] },
  })
  const append = (file, ...rows) =>
    fs.appendFileSync(file, rows.map((row) => JSON.stringify(row) + '\n').join(''))
  append(filename, { type: 'ai-title', aiTitle: 'Rebuild the studio UI' }, call('Edit', 'theme.css'))
  const agents = path.join(project, 'session', 'subagents')
  fs.mkdirSync(agents, { recursive: true })
  append(path.join(agents, 'agent-2.jsonl'), call('Bash'))
  append(path.join(agents, 'agent-1.jsonl'), call('Read', 'index.html'))
  const server = serve({ port: 0, root })
  await once(server, 'listening')
  let browser
  const url = 'http://127.0.0.1:' + server.address().port
  try {
    browser = await chromium.launch({
      headless: true,
      ...(process.platform === 'win32' ? { channel: 'msedge' } : {}),
    })
    for (const fallback of [false, true]) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 820 } })
      const page = await context.newPage()
      page.setDefaultTimeout(8500)
      const errors = []
      context.on('weberror', (err) => errors.push(err.error().message))
      if (fallback)
        await page.addInitScript(() =>
          Object.defineProperty(window, 'documentPictureInPicture', { value: undefined }),
        )
      await page.goto(url)
      await page.waitForSelector('#loading', { state: 'hidden' })
      const native = await page.evaluate(() => !!window.documentPictureInPicture)
      const opened = context.waitForEvent('page', { timeout: 4500 }).catch(() => null)
      await page.click('#mini')
      await page.waitForTimeout(650)
      console.log(
        'Mini mode',
        native ? 'Picture in Picture' : 'Popup',
        await page.locator('#mini').getAttribute('aria-pressed'),
      )
      if ((await page.locator('#mini').getAttribute('aria-pressed')) !== 'true') {
        console.log('Monitor error', await page.locator('#banner').innerText())
        throw Error('Mini monitor did not open')
      }
      const win = await opened
      if (win) {
        await win.setViewportSize({ width: 374, height: 338 })
        await win.waitForSelector('.person', { timeout: 8000 })
        assert.equal(await win.locator('.person').count(), 3)
        assert.match(await win.locator('h1').innerText(), /Rebuild/)
        if (process.env.QA) {
          await win.waitForTimeout(400)
          await win.screenshot({
            path: path.join(process.env.QA, 'mini-' + (native ? 'pip' : 'popup') + '.png'),
          })
        }
        await win.locator('.person').first().click()
        await page.waitForSelector('body[data-panel=desk] #side')
        await page.click('#settings')
        await page.click('#pref-masked')
        await win.getByText('Local session', { exact: true }).waitFor({ timeout: 5000 })
        assert.doesNotMatch(await win.locator('body').innerText(), /Rebuild|theme\.css|index\.html/)
        await page.click('#close')
        append(filename, call('AskUserQuestion'))
        await win.waitForSelector('.attention', { timeout: 6500 })
        await win.locator('.attention').click()
        await page.waitForSelector('body[data-panel=alerts] #side')
      } else {
        assert.ok(native)
        assert.equal(
          await page.evaluate(
            () => documentPictureInPicture.window.document.querySelectorAll('.person').length,
          ),
          3,
        )
      }
      await page.keyboard.press('m')
      await page.waitForSelector('#mini[aria-pressed=false]')
      assert.deepEqual(errors, [])
      await context.close()
    }
    console.log('Mini monitor and secondary window controls OK')
  } finally {
    await browser?.close()
    server.close()
    if (path.dirname(root) === os.tmpdir() && path.basename(root).startsWith('sidecar-compact-'))
      fs.rmSync(root, { recursive: true, force: true })
  }
}
test().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
