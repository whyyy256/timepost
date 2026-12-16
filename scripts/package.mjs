import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { zipSync } from 'fflate'
import { writePortable } from './portable.mjs'
writePortable()

const files = ['TimePost.html', 'TimePost-Reader.html', 'LICENSES.txt', 'index.html',
  ...readdirSync('dist/assets').map(file => 'assets/' + file)]
const assets = Object.fromEntries(files.map(file => [file, readFileSync('dist/' + file)]))
const zip = 'TimePost-site.zip'
writeFileSync('dist/' + zip, zipSync(assets, { mtime: new Date(2026, 0, 1) }))
const sums = [...files, zip].map(file =>
  createHash('sha256').update(readFileSync('dist/' + file)).digest('hex') + '  ' + file)
writeFileSync('dist/SHA256SUMS.txt', sums.join('\n') + '\n')
