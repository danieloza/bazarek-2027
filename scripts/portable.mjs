// Produce a single file with no network or server dependencies, including the stock directory.
import { buildSync } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
const read = (file) => fs.readFileSync(file, 'utf8')
const data = (file, mime) => 'data:' + mime + ';base64,' + fs.readFileSync(file).toString('base64')
const input = read('dist/index.html')
const src = (pattern) => path.join('dist', input.match(pattern)[1])
let css = read(src(/href="([^"]+\.css)"/))
// Wersja z dysku ma też moduły pobierane na żądanie w serwisie.
let js = buildSync({
  entryPoints: [src(/src="([^"]+\.js)"/)],
  bundle: true,
  format: 'esm',
  write: false,
  minify: true,
  charset: 'utf8',
}).outputFiles[0].text
const stocks = read('dist/stocks.json').replaceAll('<', '\\u003c')
const wild = read('dist/dzikie.json').replaceAll('<', '\\u003c')
const sky = data('dist/sky.webp', 'image/webp')
const bull = data('dist/bull.webp', 'image/webp')
const guest = data('dist/bull-demo.webp', 'image/webp')
const icon = data('dist/znak.svg', 'image/svg+xml')
css = css
  .replace(
    /url\(\.\/([\w-]+\.(woff2?))\)/g,
    (_, file, ext) => 'url(' + data('dist/assets/' + file, 'font/' + ext) + ')',
  )
  .replaceAll('../sky.webp', sky)
const inline = {
  'bull.webp': bull,
  'bull-demo.webp': guest,
  'sky.webp': sky,
  'bajka-zabawa-gra.mp3': data('dist/bajka-zabawa-gra.mp3', 'audio/mpeg'),
  ...Object.fromEntries(
    fs
      .readdirSync('dist')
      .filter((file) => /^team-.+\.webp$/.test(file))
      .map((file) => [file, data('dist/' + file, 'image/webp')]),
  ),
}
for (const file in inline) {
  const found = js.match(new RegExp('(["`])\\./' + file.replace('.', '\\.') + '\\1', 'g'))
  if (!found) throw Error('Brak w kodzie: ' + file)
  js = js.replaceAll(found[0], 'bazarekPliki[' + JSON.stringify(file) + ']')
}
// Wszystkie arkusze są potrzebne także przy eksporcie kart offline.
const last =
  Math.max(
    ...fs
      .readdirSync('dist/ikony')
      .filter((n) => /^\d+\.webp$/.test(n))
      .map((n) => parseInt(n, 10)),
  ) * 16
const sheets = Object.fromEntries(
  Array.from({ length: Math.floor(last / 16) + 1 }, (_, i) => [
    i,
    data('dist/ikony/' + i + '.webp', 'image/webp'),
  ]),
)
// Arkusze dzikich kart mają numery od 100 000 (WILD_ICONS w src/catalog.ts podzielone przez 16).
for (const file of fs.readdirSync('dist/dzikie'))
  sheets[100_000 + parseInt(file, 10)] = data('dist/dzikie/' + file, 'image/webp')
const licenses = ['dist/stock-world-license.txt', 'dist/licenses.txt', 'dist/stocks-provenance.md']
  .map(read)
  .join('\n\n')
const standalone = input
  .replace(/<link rel="preload".*>/g, '')
  .replace(/<!-- Byk:[\s\S]*?<\/script>/, '')
  // Plik z dysku ma wszystko w sobie, więc pierwszy kadr zastępczy niczego nie przyspiesza.
  .replace(/<!-- Pierwszy kadr[\s\S]*?<\/script>/, '<div id="root"></div>')
  .replace('./znak.svg', icon)
  .replace(/<link rel="stylesheet".*>/, () => '<style>' + css + '</style>')
  .replace(/<script type="module".*?<\/script>/, '')
  .replace('</body>', () =>
    [
      '<script type="application/json" id="local-icons">' + JSON.stringify(sheets) + '</script>',
      '<script type="application/json" id="local-stocks">' + stocks + '</script>',
      '<script type="application/json" id="local-wild">' + wild + '</script>',
      '<script type="module">const bazarekPliki=' +
        JSON.stringify(inline) +
        ';\n' +
        js.replaceAll('</script', '<\\/script') +
        '\n</script>',
      '<script type="text/plain" id="licenses">' +
        licenses.replaceAll('</script', '<\\/script') +
        '</script>',
      '</body>',
    ].join('\n'),
  )
fs.writeFileSync('Bazarek-2027.html', standalone)
console.log('Bazarek-2027.html', Math.round(Buffer.byteLength(standalone) / 1024) + ' KiB')
