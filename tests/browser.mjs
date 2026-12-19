import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const origin = `http://127.0.0.1:${server.httpServer.address().port}`
const errors = []
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 900, height: 540 } })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (!response.ok()) errors.push(response.url())
  })
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue()
    errors.push(route.request().url())
    return route.abort()
  })
  await page.goto(origin)
  await page.click('#settings')
  await page.selectOption('#quality', { index: 0 })
  await page.click('#resume')
  for (const mode of ['solo', 'duel', 'classic']) {
    await page.click(`[data-mode=${mode}]`)
    await page.click('#start')
    await page.waitForSelector('#left b')
    assert.equal(await page.isVisible('#right'), mode !== 'solo')
    if (mode === 'solo') {
      await page.keyboard.down('w')
      await page.waitForFunction(
        () => Number(document.querySelector('#left b').textContent) > 10,
        null,
        { timeout: 60000 },
      )
      await page.keyboard.up('w')
      await page.keyboard.press('c')
    }
    await page.keyboard.press('p')
    await page.click('#retry')
    await page.waitForSelector('#count small')
    await page.keyboard.press('Escape')
    await page.click('#back')
    await page.waitForSelector('#menu')
  }
  assert.deepEqual(errors, [])
  console.log('Production Chrome smoke test passed with local resources only.')
} finally {
  await browser?.close()
  server.httpServer.close()
}
