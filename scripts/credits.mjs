import fs from 'node:fs'
const deps = [
  'world-atlas',
  'topojson-client',
  'd3-geo',
  'd3-array',
  'internmap',
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  'simple-icons',
  '@fontsource/anton',
  '@fontsource/space-mono',
  '@fontsource-variable/outfit',
  '@fontsource-variable/manrope',
  'tailwindcss',
]
fs.writeFileSync(
  'public/licenses.txt',
  deps
    .map((pkg) => {
      const base = 'node_modules/' + pkg + '/LICENSE'
      return pkg + '\n' + fs.readFileSync(fs.existsSync(base) ? base : base + '.md', 'utf8')
    })
    // Flagi (src/flagi.json) to wycinek zestawu circle-flags, a nie pakiet z node_modules.
    .concat('circle-flags\n' + fs.readFileSync('src/flagi-LICENSE.md', 'utf8'))
    .join('\n\n'),
)
