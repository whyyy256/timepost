import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import fixture from '../tests/beacon.json' with { type: 'json' }
import vector from '../tests/vector.json' with { type: 'json' }

const privateText = '寄给自己的信🌿'
const destination = 'friend+test@example.org'

async function compose(page: Page, text = privateText) {
  await page.fill('#to', destination)
  await page.fill('#title', '秘密标题')
  await page.fill('#sender', '私人名字')
  await page.fill('#body', text)
  await page.click('#seal')
  await expect(page.locator('#ready')).toBeVisible()
  return (await page.locator('#message').inputValue()).split('\n').find(line => line.startsWith('https://'))!
}

test.beforeEach(async ({page}) => {
  page.on('pageerror', error => { throw error })
  page.on('console', msg => { if (msg.type() === 'error' && /Content Security Policy/.test(msg.text())) console.warn(msg.text()) })
})

test('compose without upload, mailto, locked link, no clock bypass', async ({page}) => {
  const requests: string[] = []
  page.on('request', req => requests.push(req.url()))
  await page.route(/^https:/, route => route.fulfill({ status: 404, headers: {'access-control-allow-origin':'*'} }))
  await page.goto('./')
  await expect(page.locator('#compose')).toBeVisible()
  if (process.env.CAPTURE) await page.screenshot({ path: test.info().outputPath('compose.png'), fullPage:true })
  const link = await compose(page)
  expect(link).toMatch(/^https:\/\/whyyy256.github.io\/timepost\/#tp1\./)
  const href = (await page.locator('#mailto').getAttribute('href'))!
  expect(href).toContain('mailto:friend%2Btest@example.org?subject=')
  expect(href).toContain('%23tp1.')
  for (const secret of ['秘密标题','私人名字',privateText]) expect(decodeURIComponent(href)).not.toContain(secret)
  expect(requests.every(url => url.startsWith('http://127.0.0.1:4173/timepost/'))).toBeTruthy()
  await page.locator('#mailto').evaluate(a => a.addEventListener('click', e => e.preventDefault()))
  await page.click('#mailto')
  await expect(page.locator('#feedback')).toContainText('已请求')
  await page.click('#previewLetter')
  await expect(page.locator('#remaining')).toContainText('天')
  await page.click('#write')
  await page.click('#edit')
  await expect(page.locator('#body')).toHaveValue(privateText)
  await page.goto('./' + new URL(link).hash)
  await page.reload()
  await expect(page.locator('#remaining')).toContainText('天')
  await expect(page.locator('body')).not.toContainText(privateText)
  await page.clock.setFixedTime(new Date('2110-01-01T00:00:00Z'))
  await expect(page.locator('#status')).toContainText('尚未获取')
  await expect(page.locator('#opened')).toBeHidden()
  const outside = requests.filter(url => url.startsWith('https:'))
  expect(outside.length).toBeGreaterThan(0)
  for (const url of outside) expect(url).toMatch(/^https:\/\/(api[23]?\.drand\.sh|drand\.cloudflare\.com)\/[a-f0-9]{64}\/public\/\d+$/)
})

test('valid signature opens text safely after network retry', async ({page}) => {
  await page.route(/^https:/, route => route.abort())
  await page.goto('./#' + vector.token)
  await expect(page.locator('#status')).toContainText('连接失败')
  await page.route(/^https:/, route => route.fulfill({json: fixture, headers:{'access-control-allow-origin':'*'}}))
  await page.click('#open')
  await expect(page.locator('#text')).toHaveText(vector.payload.body)
  await expect(page.locator('#text img')).toHaveCount(0)
  await expect(page.locator('#heading')).toHaveText(vector.payload.title)
  await page.click('#again')
  await expect(page.locator('#compose')).toBeVisible()
})

test('portable file, manual import and slow clock', async ({page}) => {
  await page.clock.setFixedTime(new Date('2023-12-01'))
  await page.goto(pathToFileURL(resolve('dist/TimePost.html')).href)
  await expect(page.locator('#draft')).toHaveCSS('display','grid')
  await compose(page)
  await page.click('#read')
  await page.setInputFiles('#file', {name:'letter.timepost', mimeType:'application/octet-stream', buffer:Buffer.from(vector.token)})
  await page.click('summary')
  await page.fill('#beacon', JSON.stringify({...fixture,round:1}))
  await page.click('#verify')
  await expect(page.locator('#status')).toContainText('验证失败')
  await page.fill('#beacon', JSON.stringify(fixture))
  await page.click('#verify')
  await expect(page.locator('#text')).toHaveText(vector.payload.body)
})

test('small screen, long mail, manual clipboard and attachment fallback', async ({page}) => {
  await page.setViewportSize({width:375,height:800})
  await page.addInitScript(() => Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await page.goto('./#tp1.broken')
  await expect(page.locator('#importError')).toContainText('无法识别')
  await page.click('#write')
  const link = await compose(page, '你好！'.repeat(350))
  await expect(page.locator('#copyBody')).toHaveClass('primary')
  await page.click('#copyBody')
  expect(await page.locator('#selection').inputValue()).toContain(link)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.click('#attach')
  await expect(page.locator('#instructions')).toContainText('手动添加附件')
  expect(await page.locator('#message').inputValue()).not.toContain('#tp1.')
  const download = page.waitForEvent('download')
  await page.click('#save')
  const file = await (await download).path()
  await page.click('#read')
  await page.setInputFiles('#file',file)
  await expect(page.locator('#remaining')).toContainText('天')
})
