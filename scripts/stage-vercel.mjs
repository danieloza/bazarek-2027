import { cp, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const target = process.argv[2]
if (!target) throw new Error('Podaj katalog paczki Vercel.')
const output = resolve(target, '.vercel/output')
const endpoint = resolve(output, 'functions/api/skin-prices.func')
await mkdir(endpoint, { recursive: true })
await cp('dist', resolve(output, 'static'), {
  recursive: true,
  filter: (path) => !path.endsWith('stocks-provenance.md'),
})
await cp('api/skin-prices.cjs', resolve(endpoint, 'skin-prices.cjs'))
await cp('public/dzikie.json', resolve(endpoint, 'dzikie.json'))
await writeFile(resolve(endpoint, 'index.cjs'),
  'module.exports = require("./skin-prices.cjs").createSkinPricesHandler(require("./dzikie.json").skins)\n')
await writeFile(resolve(endpoint, '.vc-config.json'), JSON.stringify({
  runtime: 'nodejs22.x',
  handler: 'index.cjs',
  launcherType: 'Nodejs',
  maxDuration: 10,
}))
await writeFile(resolve(output, 'config.json'), '{"version":3}\n')
