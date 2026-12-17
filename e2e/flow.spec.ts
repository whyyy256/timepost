import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { readFile, writeFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import fixture from '../tests/beacon.json' with { type: 'json' }
import vector from '../tests/vector.json' with { type: 'json' }

const beaconRequest = (url: URL) => ['api.drand.sh','api2.drand.sh','api3.drand.sh','drand.cloudflare.com'].includes(url.hostname)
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

test('compose without upload, mailto, locked link, no clock bypass', async ({page,baseURL}) => {
  const requests: string[] = []
  page.on('request', req => requests.push(req.url()))
  await page.route(beaconRequest, route => route.fulfill({ status: 404, headers: {'access-control-allow-origin':'*'} }))
  await page.goto('./')
  await expect(page.locator('#compose')).toBeVisible()
  if (process.env.CAPTURE) await page.screenshot({ path: test.info().outputPath('compose.png'), fullPage:true })
  const link = await compose(page)
  expect(link).toMatch(/^https:\/\/whyyy256.github.io\/timepost\/#tp1\./)
  const href = (await page.locator('#mailto').getAttribute('href'))!
  expect(href).toContain('mailto:friend%2Btest@example.org?subject=')
  expect(href).toContain('%23tp1.')
  for (const secret of ['秘密标题','私人名字',privateText]) expect(decodeURIComponent(href)).not.toContain(secret)
  expect(requests.every(url => url.startsWith(baseURL!))).toBeTruthy()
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
  const outside = requests.filter(url => !url.startsWith(baseURL!))
  expect(outside.length).toBeGreaterThan(0)
  for (const url of outside) expect(url).toMatch(/^https:\/\/(api[23]?\.drand\.sh|drand\.cloudflare\.com)\/[a-f0-9]{64}\/public\/\d+$/)
})

test('valid signature opens text safely after network retry', async ({page}) => {
  await page.route(beaconRequest, route => route.abort())
  await page.goto('./#' + vector.token)
  await expect(page.locator('#status')).toContainText('连接失败')
  await page.route(beaconRequest, route => route.fulfill({json: fixture, headers:{'access-control-allow-origin':'*'}}))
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

test('opening mail keeps the unsaved letter in place and still guards a real refresh', async ({ page }) => {
  await page.goto('./')
  await page.uncheck('#autosave')
  await compose(page)
  const send = page.locator('#mailto')
  await expect(send).toHaveAttribute('href', /^mailto:friend%2Btest@example.org\?subject=/)
  await expect(send).toHaveAttribute('target', '_blank')
  const prompts: string[] = []
  page.on('dialog', async dialog => {
    prompts.push(dialog.type())
    await dialog.dismiss()
  })

  // Substitute a stand-in for the OS handler to exercise navigation without launching a mail app.
  await send.evaluate(link => link.setAttribute('href', 'about:blank'))
  const popup = page.waitForEvent('popup')
  await send.click()
  const mail = await popup
  expect(await mail.evaluate(() => window.opener === null)).toBe(true)
  await mail.close()
  await page.bringToFront()
  expect(prompts).toEqual([])
  await expect(page.locator('#ready')).toBeVisible()
  await expect(page.locator('#feedback')).toContainText('已请求')
  await page.click('#attach')
  await expect(send).toHaveAttribute('target', '_blank')
  await expect(send).toHaveAttribute('href', /^mailto:/)
  await page.evaluate(() => { setTimeout(() => location.reload(), 0) })
  await expect.poll(() => prompts).toEqual(['beforeunload'])
  await page.click('#edit')
  await expect(page.locator('#body')).toHaveValue(privateText)
  expect(await saved(page)).toBeNull()
})

test('failed writes preserve the leave guard, including after encryption', async ({page}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError') }
  })
  await page.goto('./')
  const guarded = () => page.evaluate(() =>
    !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
  expect(await guarded()).toBe(false)
  const warning = page.locator('#draftWarning')
  await expect(warning).not.toContainText('自动保存失败')
  for (const [id, value] of Object.entries({
    to: destination, title: '标题', sender: '署名', body: privateText, date: '2099-02-01', time: '11:30',
  })) {
    const input = page.locator('#' + id)
    const original = await input.inputValue()
    await input.fill(value)
    expect(await guarded()).toBe(true)
    await expect(warning).toContainText('自动保存失败')
    await expect(warning).toBeVisible()
    await input.fill(original)
    expect(await guarded()).toBe(false)
  }
  await compose(page)
  expect(await guarded()).toBe(true)
  await page.click('#read')
  expect(await guarded()).toBe(true)
  await page.click('#write')
  page.once('dialog', dialog => dialog.accept())
  await page.click('#new')
  expect(await guarded()).toBe(false)
  await expect(warning).not.toContainText('自动保存失败')
  await page.click('#read')
  expect(await guarded()).toBe(false)
})

test('blocked storage still lets the user cancel a real reload', async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Blocked', 'SecurityError') },
  }))
  await page.goto('./')
  await page.click('#body')
  await page.keyboard.insertText(privateText)
  const confirm = page.waitForEvent('dialog', { timeout: 5000 })
  await page.evaluate(() => { setTimeout(() => location.reload(), 0) })
  const dialog = await confirm
  expect(dialog.type()).toBe('beforeunload')
  await dialog.dismiss()
  await expect(page.locator('#body')).toHaveValue(privateText)
  await page.click('#body')
  const dialogTypes: string[] = []
  page.once('dialog', async d => { dialogTypes.push(d.type()); await d.accept() })
  await page.reload()
  expect(dialogTypes).toEqual(['beforeunload'])
  await expect(page.locator('#body')).toHaveValue('')
  await expect(page.locator('#draftWarning')).toContainText('无法读取')
})

const draftKey = 'timepost:draft:v1'
const saved = (page: Page) => page.evaluate(key => localStorage.getItem(key), draftKey)

test('restore the six local fields, then cancel or confirm clearing', async ({ page }) => {
  await page.goto('./')
  await page.evaluate(() => localStorage.setItem('unrelated', 'keep'))
  const clear = page.locator('#clearDraft')
  await expect(clear).toBeEnabled()
  const initialDate = await page.inputValue('#date')
  const values = {
    to: destination, title: '未来 🌟', sender: '旅人',
    body: ' 第一行\n\n正文 <b>🌿</b> ', date: '2098-07-06', time: '12:34',
  }
  for (const [id, value] of Object.entries(values)) await page.fill('#' + id, value)
  expect(JSON.parse((await saved(page))!)).toEqual(values)
  await expect(page.locator('#draftStatus')).toHaveText('仅在本机以明文保存')
  const prompts: string[] = []
  page.on('dialog', async dialog => {
    prompts.push(dialog.type())
    if (prompts.length === 1) await dialog.dismiss()
    else await dialog.accept()
  })
  await page.reload()
  expect(prompts).toEqual([])
  await expect(page.locator('#draftStatus')).toHaveText('仅在本机以明文保存')
  for (const [id, value] of Object.entries(values)) await expect(page.locator('#' + id)).toHaveValue(value)
  await expect(page.locator('#count')).toContainText(String(Buffer.byteLength(values.body)))
  await clear.click()
  await expect(page.locator('#body')).toHaveValue(values.body)
  expect(await saved(page)).not.toBeNull()
  await clear.click()
  expect(prompts).toEqual(['confirm','confirm'])
  await expect(clear).toBeEnabled()
  expect(await saved(page)).toBeNull()
  expect(await page.evaluate(() => localStorage.getItem('unrelated'))).toBe('keep')
  await page.reload()
  for (const id of ['to','sender','title','body']) await expect(page.locator('#' + id)).toHaveValue('')
  await expect(page.locator('#date')).toHaveValue(initialDate)
  await expect(page.locator('#time')).toHaveValue('00:00')
})

test('opening a received letter never saves it or overwrites the local draft', async ({ page }) => {
  await page.goto('./')
  await page.fill('#body',privateText)
  const original = await saved(page)
  await page.route(beaconRequest, route => route.fulfill({json:fixture,headers:{'access-control-allow-origin':'*'}}))
  await page.goto('./#' + vector.token)
  await page.reload()
  await expect(page.locator('#text')).toHaveText(vector.payload.body)
  await expect(page.locator('#body')).toHaveValue('')
  expect(await saved(page)).toEqual(original)
  await page.click('#write')
  await expect(page.locator('#body')).toHaveValue(privateText)
  await page.fill('#body','')
  expect(await saved(page)).toBeNull()
})

test('keep the editable draft after sealing and allow clearing from the mail preview', async ({ page }) => {
  await page.goto('./')
  await compose(page)
  expect(JSON.parse((await saved(page))!).body).toBe(privateText)
  await page.reload()
  await expect(page.locator('#body')).toHaveValue(privateText)
  await page.click('#seal')
  await expect(page.locator('#ready')).toBeVisible()
  page.once('dialog', dialog => dialog.accept())
  await page.click('#clearDraft')
  await expect(page.locator('#compose')).toBeVisible()
  await expect(page.locator('#body')).toHaveValue('')
  await expect(page.locator('#message')).toHaveValue('')
  expect(await saved(page)).toBeNull()
})

test('invalid local data cannot break the form or inject markup', async ({page}) => {
  await page.goto('./')
  await page.evaluate(key => localStorage.setItem(key, '{"body":"<img src=x>","date":1}'), draftKey)
  await page.reload()
  await expect(page.locator('#draftWarning')).toContainText('无法恢复')
  await expect(page.locator('#body')).toHaveValue('')
  await page.fill('#body',privateText)
  await page.reload()
  await expect(page.locator('#body')).toHaveValue(privateText)
})

test('a reopened draft can be cleared without leaving a stale mail preview in the original tab', async ({page,context}) => {
  await page.goto('./')
  await compose(page)
  const other = await context.newPage()
  await other.goto('./')
  await expect(other.locator('#body')).toHaveValue(privateText)
  other.once('dialog', dialog => dialog.accept())
  await other.click('#clearDraft')
  await expect(page.locator('#body')).toHaveValue('')
  await expect(page.locator('#draftStatus')).toHaveText('仅在本机以明文保存')
  await expect(page.locator('#ready')).toBeHidden()
  expect(await saved(page)).toBeNull()
})

test('Two Beijing shortcuts allow manual date and time edits that survive reload', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-16T16:05:33Z'))
  await page.setViewportSize({width: 375, height: 812})
  await page.goto('./')
  await expect(page.locator('#presets button')).toHaveText(['明年元旦', '一年后'])
  const active = page.locator('#presets [aria-pressed=true]')
  await expect(active).toHaveCount(0)
  await expect(page.locator('#date')).toHaveValue('2027-01-01')
  await expect(page.locator('#time')).toHaveValue('00:00')
  await page.click('#year')
  await expect(active).toHaveText('一年后')
  await expect(page.locator('#date')).toHaveValue('2027-12-17')
  await expect(page.locator('#time')).toHaveValue('00:05')
  await page.click('#newYear')
  await expect(active).toHaveText('明年元旦')
  await expect(page.locator('#date')).toHaveValue('2027-01-01')
  await expect(page.locator('#time')).toHaveValue('00:00')
  await page.fill('#date', '2028-02-29')
  await page.fill('#time', '08:59')
  await expect(active).toHaveCount(0)
  await page.reload()
  await expect(active).toHaveCount(0)
  await expect(page.locator('#date')).toHaveValue('2028-02-29')
  await expect(page.locator('#time')).toHaveValue('08:59')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})

test('autosave opt-out requires confirmation for an existing draft, removes its copy, preserves the form and persists', async ({page}) => {
  await page.goto('./')
  const toggle = page.locator('#autosave')
  await page.fill('#body', privateText)
  page.once('dialog', d => d.dismiss())
  await toggle.click()
  await expect(toggle).toBeChecked()
  expect(await saved(page)).not.toBeNull()
  page.once('dialog', d => d.accept())
  await toggle.click()
  await expect(toggle).not.toBeChecked()
  await expect(page.locator('#body')).toHaveValue(privateText)
  await page.click('#year')
  await page.fill('#body', 'private unsaved text')
  expect(await saved(page)).toBeNull()
  expect(await page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', {cancelable:true})))).toBe(true)
  page.once('dialog', d => d.accept())
  await page.reload()
  await expect(toggle).not.toBeChecked()
  await expect(page.locator('#body')).toHaveValue('')
  await page.fill('#body', 'new draft')
  expect(await saved(page)).toBeNull()
  await toggle.click()
  expect(JSON.parse((await saved(page))!).body).toBe('new draft')
})

test('disabling in a second tab prevents stale draft writes', async ({page,context}) => {
  await page.goto('./')
  await page.fill('#body',privateText)
  const other = await context.newPage()
  await other.goto('./')
  await expect(other.locator('#body')).toHaveValue(privateText)
  other.once('dialog',d => d.accept())
  await other.click('#autosave')
  await expect(page.locator('#autosave')).not.toBeChecked()
  await page.fill('#body','private')
  expect(await saved(page)).toBeNull()
  await other.click('#autosave')
  await expect(page.locator('#autosave')).not.toBeChecked()
  await expect(page.locator('#body')).toHaveValue('private')
})

async function archive(page: Page) {
  const download = page.waitForEvent('download')
  await page.click('#saveArchive')
  const zip = await download
  expect(zip.suggestedFilename()).toMatch(/^TimePost-\d+\.zip$/)
  return unzipSync(await readFile(await zip.path()))
}

test('pre-unlock ZIP contains no draft, plaintext or future beacon', async ({page}) => {
  await page.goto('./')
  const link = await compose(page)
  const files = await archive(page)
  expect(Object.keys(files).sort()).toEqual(['README.txt','TimePost-Reader.html','letter.age','letter.timepost'])
  expect(strFromU8(files['letter.timepost'])).toBe(new URL(link).hash.slice(1))
  expect(strFromU8(files['letter.age'])).toContain('BEGIN AGE ENCRYPTED FILE')
  for (const file of Object.values(files)) {
    for (const secret of [privateText, destination, '秘密标题', '私人名字']) expect(strFromU8(file)).not.toContain(secret)
  }
  await page.click('#previewLetter')
  expect((await archive(page))['beacon.json']).toBeUndefined()
})

test('independent reader verifies a published tp1 letter and rejects tampering with no network', async ({page,context}, info) => {
  await page.route(beaconRequest, route => route.fulfill({json: fixture, headers:{'access-control-allow-origin':'*'}}))
  await page.goto('./#' + vector.token)
  await expect(page.locator('#text')).toHaveText(vector.payload.body)
  const files = await archive(page)
  expect(JSON.parse(strFromU8(files['beacon.json']))).toEqual(fixture)
  expect(strFromU8(files['README.txt'])).toContain(String(fixture.round))
  const path = info.outputPath('TimePost-Reader.html')
  await writeFile(path, files['TimePost-Reader.html'])
  await context.setOffline(true)
  const reader = await context.newPage()
  const requests: string[] = []
  reader.on('request', req => { if (req.url().startsWith('http')) requests.push(req.url()) })
  await reader.goto(pathToFileURL(path).href)
  await reader.setInputFiles('#letterFile', {name:'letter.timepost',mimeType:'application/octet-stream',buffer:Buffer.from(files['letter.timepost'])})
  await expect(reader.locator('#schedule')).toContainText(String(fixture.round))
  await reader.setInputFiles('#beaconFile',{name:'beacon.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...fixture,round:1}))})
  await expect(reader.locator('#result')).toContainText('验证失败')
  await expect(reader.locator('#letter')).toBeHidden()
  await reader.setInputFiles('#beaconFile',{name:'beacon.json',mimeType:'application/json',buffer:Buffer.from(files['beacon.json'])})
  await expect(reader.locator('#text')).toHaveText(vector.payload.body)
  await expect(reader.locator('#text img')).toHaveCount(0)
  await reader.setInputFiles('#letterFile',{name:'letter.age',mimeType:'application/octet-stream',buffer:Buffer.from(files['letter.age'])})
  await reader.fill('#beacon',JSON.stringify(fixture))
  await reader.click('#manual')
  await expect(reader.locator('#heading')).toHaveText(vector.payload.title)
  expect(requests).toEqual([])
})

function scan(png: Buffer) {
  const {width,height,data} = PNG.sync.read(png)
  return jsQR(new Uint8ClampedArray(data), width, height)?.data
}

test('postcard download scans back to the recipient and preserves the mail workflow', async ({page, browser, baseURL}) => {
  await page.setViewportSize({width: 375, height: 812})
  await page.goto('./')
  await page.fill('#body', privateText)
  const original = await saved(page)
  const requests: string[] = []
  page.on('request', r => requests.push(r.url()))
  await page.click('#share')
  await page.fill('#shareEmail', destination)
  await page.click('#shareForm .primary')
  await expect(page.locator('#sharePreview')).toBeVisible()
  expect(await page.locator('#shareDialog').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  const pending = page.waitForEvent('download')
  await page.click('#saveImage')
  const download = await pending
  expect(download.suggestedFilename()).toBe('TimePost.png')
  const png = await readFile(await download.path())
  const {width,height,data} = PNG.sync.read(png)
  // The envelope icon is part of the exported PNG, including in the portable version.
  expect(data.readUInt32BE(4 * (140 * width + 135))).toBe(0x168746ff)
  const code = jsQR(new Uint8ClampedArray(data),width,height)!
  const url = code.data
  const {topLeftFinderPattern,topRightFinderPattern,bottomLeftFinderPattern} = code.location
  for (const point of [topLeftFinderPattern,topRightFinderPattern,bottomLeftFinderPattern]) {
    const offset = 4 * (Math.round(point.y) * width + Math.round(point.x))
    expect(data.subarray(offset,offset + 3).toString('hex')).toBe('106b39')
  }
  // Keep the full four-module border free from lettering and the envelope.
  const modules = 17 + 4 * code.version
  const step = Math.round((topRightFinderPattern.x - topLeftFinderPattern.x) / (modules - 7))
  const x = Math.round(topLeftFinderPattern.x - 3.5 * step)
  const y = Math.round(topLeftFinderPattern.y - 3.5 * step)
  const size = modules * step
  for (let row = -4 * step; row < size + 4 * step; row++) {
    for (let col = -4 * step; col < size + 4 * step; col++) {
      if (row >= 0 && row < size && col >= 0 && col < size) continue
      const offset = 4 * ((row + y) * width + col + x)
      if (data.readUInt32BE(offset) !== 0xffffffff) throw Error('QR quiet zone is not clear')
    }
  }
  expect(url).toBe('https://whyyy256.github.io/timepost/#to=friend%2Btest@example.org')
  // The entire card should also scan when forwarded at half resolution.
  const smaller = await page.locator('#shareImage').evaluate(img => {
    const canvas = document.createElement('canvas')
    canvas.width = 540
    canvas.height = 720
    canvas.getContext('2d')!.drawImage(img as HTMLImageElement,0,0,540,720)
    return canvas.toDataURL().split(',')[1]
  })
  expect(scan(Buffer.from(smaller, 'base64'))).toBe(url)
  expect(requests.filter(u => /^https?:/.test(u))).toEqual([])
  expect(await saved(page)).toBe(original)
  await page.click('#editEmail')
  await expect(page.locator('#shareEmail')).toHaveValue(destination)
  await page.click('#shareDialog [aria-label="关闭分享"]')
  await expect(page.locator('#shareEmail')).toHaveValue('')
  await expect(page.locator('#body')).toHaveValue(privateText)

  const recipient = await browser.newPage()
  try {
    const target = new URL(new URL(url!).hash,baseURL)
    await recipient.goto(target.href)
    await expect(recipient.locator('#to')).toHaveValue(destination)
    await expect(recipient.locator('#body')).toHaveValue('')
    expect(new URL(recipient.url()).hash).toBe('')
    await recipient.fill('#body','回复')
    await recipient.click('#seal')
    await expect(recipient.locator('#mailto')).toHaveAttribute('href', /^mailto:friend%2Btest@example.org\?subject=/)
  } finally { await recipient.close() }
})

test('postcard links never silently replace existing draft recipients or text', async ({page}) => {
  await page.goto('./')
  await page.fill('#to', destination)
  await page.fill('#body',privateText)
  const original = await saved(page)
  await page.goto('./#to=another@example.com')
  await expect(page.locator('#inviteActions')).toBeVisible()
  await expect(page.locator('#to')).toHaveValue(destination)
  await page.click('#declineInvite')
  expect(await saved(page)).toBe(original)
  await page.goto('./#to=another@example.com')
  await page.click('#acceptInvite')
  await expect(page.locator('#to')).toHaveValue('another@example.com')
  await expect(page.locator('#body')).toHaveValue(privateText)
  await page.reload()
  await expect(page.locator('#to')).toHaveValue('another@example.com')
  await expect(page.locator('#body')).toHaveValue(privateText)
  await page.goto('./#to=other@example.com%0ABcc%3Aa@example.org')
  await expect(page.locator('#inviteNotice')).toContainText('无效')
  await expect(page.locator('#to')).toHaveValue('another@example.com')
  await expect(page.locator('#body')).toHaveValue(privateText)
})

test('postcard validates addresses and respects disabled draft saving', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  await page.goto('./')
  await page.click('#autosave')
  await page.click('#share')
  await page.fill('#shareEmail','a@localhost')
  await page.click('#shareForm .primary')
  await expect(page.locator('#shareError')).toContainText('有效')
  await expect(page.locator('#saveImage')).not.toHaveAttribute('href',/.+/)
  await page.click('#shareDialog [aria-label="关闭分享"]')
  await page.goto('./#to=me%2Bmail@example.com')
  await expect(page.locator('#to')).toHaveValue('me+mail@example.com')
  expect(await saved(page)).toBeNull()
  await page.fill('#to','updated@example.org')
  await expect(page.locator('#inviteNotice')).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('portable file generates an offline postcard with a long address', async ({page,context}) => {
  await context.setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/TimePost.html')).href)
  await page.click('#share')
  const email = 'a'.repeat(64) + '@' + ('b'.repeat(60) + '.').repeat(3) + 'co'
  await page.fill('#shareEmail',email)
  await page.click('#shareForm .primary')
  await expect(page.locator('#sharePreview')).toBeVisible()
  const png = (await page.getAttribute('#shareImage','src'))!.split(',')[1]
  expect(scan(Buffer.from(png,'base64'))).toBe('https://whyyy256.github.io/timepost/#to=' + email)
})

test('compact layouts keep navigation and primary controls accessible in both themes', async ({page}) => {
  await page.goto('./')
  for (const [width, height] of [[1366,768],[390,844],[320,568]]) {
    await page.setViewportSize({width,height})
    await page.emulateMedia({colorScheme: width === 320 ? 'dark' : 'light'})
    await page.click('#write')
    await expect(page.locator('#write')).toHaveAttribute('aria-pressed', 'true')
    for (const id of ['to','body','date','time','seal','autosave','clearDraft']) {
      await expect(page.locator('#' + id)).toBeVisible()
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.click('#read')
    await expect(page.locator('#read')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#token')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

test('draft toolbar stays stable while picking times and clearing with either preference', async ({page}) => {
  await page.goto('./')
  const status = page.locator('#draftStatus')
  const clear = page.locator('#clearDraft')
  for (const enabled of [true, false]) {
    await page.locator('#autosave').setChecked(enabled)
    const message = enabled ? '仅在本机以明文保存' : '仅本页保留，刷新会丢失'
    await expect(status).toHaveText(message)
    await expect(clear).toBeEnabled()
    await page.click('#year')
    await expect(status).toHaveText(message)
    await page.fill('#body', privateText)
    await expect(status).toHaveText(message)
    await expect(page.locator('#year')).toHaveAttribute('aria-pressed', 'true')
    page.once('dialog', d => d.accept())
    await clear.click()
    await expect(clear).toBeEnabled()
    await expect(status).toHaveText(message)
    await expect(page.locator('#body')).toHaveValue('')
    await expect(page.locator('#presets [aria-pressed=true]')).toHaveCount(0)
    expect(await saved(page)).toBeNull()
  }
})

test('custom Beijing pickers handle leap day, time, cancellation and restoring a draft', async ({page}) => {
  await page.clock.setFixedTime(new Date('2026-12-16T16:05:33Z'))
  await page.setViewportSize({width:375,height:812})
  await page.goto('./')
  await page.click('#year')
  await page.click('#date')
  await page.click('[aria-label="下个月"]')
  await page.click('[aria-label="下个月"]')
  await page.click('#days [aria-label="2028-02-29"]')
  await expect(page.locator('#date')).toHaveValue('2028-02-29')
  await expect(page.locator('#presets [aria-pressed=true]')).toHaveCount(0)
  await page.click('#pickTime')
  await page.getByRole('button',{name:'23',exact:true}).first().click()
  await page.click('#minutes button:last-child')
  await expect(page.locator('#applyClock')).toHaveText('确定 23:59')
  await page.click('#applyClock')
  await page.click('#time')
  await page.click('#hours button:first-child')
  await page.keyboard.press('Escape')
  await expect(page.locator('#time')).toHaveValue('23:59')
  await page.reload()
  await expect(page.locator('#time')).toHaveValue('23:59')
  await expect(page.locator('#date')).toHaveValue('2028-02-29')
  await page.click('#pickDate')
  await page.click('#today')
  await expect(page.locator('#date')).toHaveValue('2026-12-17')
})

test('custom Beijing pickers fit narrow screens and support typed times and keyboard selection', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  await page.emulateMedia({colorScheme:'dark'})
  await page.goto('./')
  await page.fill('#date','20990201')
  await page.fill('#time','0935')
  await expect(page.locator('#date')).toHaveValue('2099-02-01')
  await expect(page.locator('#time')).toHaveValue('09:35')
  await page.press('#date','ArrowDown')
  await expect(page.locator('#calendarBox')).toBeVisible()
  expect(await page.locator('#calendarBox').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(page.locator('#date')).toHaveValue('2099-02-02')
  await page.click('#pickTime')
  await page.click('#clearTime')
  await expect(page.locator('#time')).toHaveValue('')
})
