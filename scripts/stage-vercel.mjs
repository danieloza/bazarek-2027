import { cp, mkdir, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'

const target = process.argv[2]
if (!target) throw new Error('Podaj katalog paczki Vercel.')
const output = resolve(target, '.vercel/output')
await cp('dist', resolve(output, 'static'), {
  recursive: true,
  filter: (path) => !path.endsWith('stocks-provenance.md'),
})
// Każda funkcja to osobny katalog: jej pliki, wejście index.cjs i opis dla Vercela.
async function endpoint(name, files, entry) {
  const folder = resolve(output, `functions/api/${name}.func`)
  await mkdir(folder, { recursive: true })
  for (const file of files) await cp(file, resolve(folder, basename(file)))
  await writeFile(resolve(folder, 'index.cjs'), `module.exports = ${entry}\n`)
  await writeFile(resolve(folder, '.vc-config.json'), JSON.stringify({
    runtime: 'nodejs22.x',
    handler: 'index.cjs',
    launcherType: 'Nodejs',
    maxDuration: 10,
  }))
}
await endpoint('skin-prices', ['api/skin-prices.cjs', 'public/dzikie.json'],
  'require("./skin-prices.cjs").createSkinPricesHandler(require("./dzikie.json").skins)')
await endpoint('market-prices', ['api/market-prices.cjs', 'api/instruments.json'],
  'require("./market-prices.cjs").createMarketPricesHandler()')
await endpoint('company-facts', [
  ...['api/company-facts.cjs', 'api/company-figures.cjs', 'api/company-note.cjs', 'api/companies.json'],
], 'require("./company-facts.cjs").createCompanyFactsHandler()')
// Angielska strona ma adres /en, tak samo jak na Cloudflare, a nie /en.html.
await writeFile(
  resolve(output, 'config.json'),
  JSON.stringify({ version: 3, overrides: { 'en.html': { path: 'en' } } }) + '\n',
)
