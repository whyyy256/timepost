import { test, expect } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'
import { beijing } from '../src/time.ts'
import { chain, verified, relays, beaconURL } from '../src/drand.ts'

test('real browser, mail link, quicknet CORS and offline recovery', async ({ page, context }, info) => {
  test.setTimeout(135000)
  await page.goto('./')
  const target = Math.ceil((Date.now() + 22000) / 60000) * 60000
  const date = beijing(target)
  await page.fill('#to', 'demo@example.org')
  await page.fill('#body', '真实信标 · 测试 📬')
  await page.fill('#date', date.slice(0,10))
  await page.fill('#time', date.slice(11,16))
  await page.click('#seal')
  const uri = new URL((await page.getAttribute('#mailto', 'href'))!)
  const link = uri.searchParams.get('body')!.split('\r\n').find(line => line.startsWith('https:'))!
  await page.goto('./' + new URL(link).hash)
  await page.reload()
  await expect(page.locator('#remaining')).toContainText('天')
  console.log('UTC target',new Date(target).toISOString())
  await page.click('#open')
  await expect(page.locator('#status')).toContainText('尚未获取', {timeout:10000})
  expect(Date.now()).toBeLessThan(target)
  await expect(page.locator('#opened')).toBeHidden()

  await Promise.all(relays.map(async host => {
    try {
      const start = Date.now()
      const data = await page.evaluate(async url => {
        const get = async (path:string) => {
          const response = await fetch(path, {credentials:'omit',signal:AbortSignal.timeout(8000)})
          if (!response.ok) throw Error(String(response.status))
          return response.json()
        }
        const latest = await get(url)
        const exact = await get(url.replace('latest',String(latest.round)))
        return {latest,exact}
      }, beaconURL(host,'latest'))
      const ms = Date.now() - start
      await verified(data.latest, data.latest.round)
      await verified(data.exact, data.latest.round)
      console.log(host, chain.metadata.beaconID, data.latest.round, ms, 'ms, verified')
    } catch (err) { console.warn(host, String(err)) }
  }))
  await expect(page.locator('#text')).toHaveText('真实信标 · 测试 📬', {timeout: 96000})
  expect(Date.now()).toBeGreaterThanOrEqual(target)
  console.log('Decrypted at', new Date().toISOString())
  const download = page.waitForEvent('download')
  await page.click('#saveArchive')
  const files = unzipSync(await readFile(await (await download).path()))
  const path = info.outputPath('TimePost-Reader.html')
  await writeFile(path, files['TimePost-Reader.html'])
  await context.setOffline(true)
  const reader = await context.newPage()
  await reader.goto(pathToFileURL(path).href)
  await reader.setInputFiles('#letterFile', {name:'letter.timepost', mimeType:'application/octet-stream', buffer:Buffer.from(files['letter.timepost'])})
  await reader.setInputFiles('#beaconFile', {name:'beacon.json', mimeType:'application/json', buffer:Buffer.from(files['beacon.json'])})
  await expect(reader.locator('#text')).toHaveText('真实信标 · 测试 📬')
  console.log('Verified offline recovery from ZIP')
})
