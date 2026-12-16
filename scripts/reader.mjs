import { build } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { inline } from './portable.mjs'

// Build the independent reader first, so even a file:// copy of the writer
// can create a complete backup without fetching code from a server.
const dir = 'src/generated'
await build({
  configFile: false, base: './', publicDir: false,
  build: {
    target: 'es2020', modulePreload: false, outDir: dir, emptyOutDir: true,
    rollupOptions: { input: 'reader.html' },
  },
})
const html = inline(dir, 'reader.html')
mkdirSync('public', {recursive:true})
writeFileSync('public/TimePost-Reader.html', html)
writeFileSync(dir + '/reader.txt', Buffer.from(html).toString('base64'))
