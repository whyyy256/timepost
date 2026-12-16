import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

// Distribute copyright notices with both the website and its standalone copy.
const dependencies = [
  'tlock-js', 'drand-client', 'fflate', 'buffer', 'base64-js', 'ieee754', '@noble/curves', '@noble/hashes',
  ...['aead','binary','chacha','chacha20poly1305','constant-time','int','poly1305','wipe']
    .map(name => '@stablelib/' + name),
]
const mit = readFileSync('LICENSE','utf8')
// qrcode-generator ships its MIT notice in the source header.
const qrLicense = mit.replace('2026 TimePost contributors', '2009 Kazuhiko Arase')
const licenses = [mit, 'qrcode-generator\n' + qrLicense, ...dependencies.map(name => {
  const file = ['tlock-js','drand-client'].includes(name) ? 'LICENSE-MIT' : 'LICENSE'
  return name + '\n' + readFileSync('node_modules/' + name + '/' + file, 'utf8')
})].join('\n\n')

export function inline(dir, entry) {
  const read = path => readFileSync(dir + '/' + path, 'utf8')
  let html = read(entry)
  for (const [kind, pattern] of [
    ['script', /<script type="module" crossorigin src="([^"]+)"><\/script>/],
    ['style', /<link rel="stylesheet" crossorigin href="([^"]+)">/],
  ]) {
    const [, path] = html.match(pattern)
    const code = read(path).replace(/\r\n/g, '\n')
    if (code.includes('</' + kind)) throw Error('Unexpected end tag')
    const hash = createHash('sha256').update(code).digest('base64')
    const tag = kind === 'script' ? '<script type="module">' : '<style>'
    html = html.replace(pattern, () => tag + code + '</' + kind + '>')
      .replace(kind + "-src 'self'", kind + "-src 'sha256-" + hash + "'")
  }
  return html.replace('</body>', () =>
    '<template id="licenses">' + licenses.replaceAll('&','&amp;').replaceAll('<','&lt;') + '</template></body>')
}

export function writePortable() {
  writeFileSync('dist/LICENSES.txt', licenses)
  writeFileSync('dist/TimePost.html', inline('dist', 'index.html'))
}
