// Wszystkie teksty strony, które mają mieć tłumaczenie: tr('…'), tr`…`, tabele words(…) i later(…). `node scripts/teksty.mjs`
// wypisuje te, których nie ma w słowniku, i te, których już nikt nie używa.
import ts from 'typescript'
import { readdirSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const root = new URL('../src/', import.meta.url)
// W tabelach stoją też kolory, adresy, selektory, skróty z giełdy i identyfikatory. Tych się nie tłumaczy.
const raw = /^(\d+ ?[mh]|#[\da-f]+|[.#][\w-].*|https?:.*|[A-Z\d:]+)$/
// Skróty, które wyglądają jak identyfikator, a po angielsku brzmią inaczej.
const real = new Set(['GPW', 'USA', 'RPA', 'BAJKA', 'ZABAWA', 'GRA'])
const ids = new Set([
  ...'all close burn left right center edges gpw world name me timeout untimeout ban unban slow slowoff clear mod'.split(
    ' ',
  ),
  ...'unmod r h m b w euro YouTube Facebook Discord Twitch Kick X Hyperliquid TradingView DANIELOZA'.split(
    ' ',
  ),
  'Yahoo Finance',
])
// Jednostki stoją w kodzie po polsku, a tłumaczy je dopiero format liczby.
const units = ['zł', 'zł/m²', 'pkt']
export function texts() {
  const found = new Map()
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .map((name) => name.replaceAll('\\', '/'))
    .filter((name) => /\.(tsx?|js)$/.test(name) && !/^lang\/(index|en)/.test(name))
  for (const name of files) {
    const file = ts.createSourceFile(
      name,
      readFileSync(new URL(name, root), 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    )
    const keep = (node, text) => {
      if (/\p{L}/u.test(text) && !found.has(text))
        found.set(text, `${name}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}`)
    }
    const visit = (node, table) => {
      if (ts.isTaggedTemplateExpression(node) && node.tag.getText() === 'tr') {
        const { template } = node
        if (ts.isNoSubstitutionTemplateLiteral(template)) keep(node, template.text)
        else
          keep(
            node,
            template.head.text +
              template.templateSpans.map((span, i) => `{${i}}${span.literal.text}`).join(''),
          )
      } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const [first] = node.arguments
        if (node.expression.text === 'tr' && ts.isStringLiteralLike(first)) keep(node, first.text)
        // words(tabela, 'label') tłumaczy tylko wymienione pola.
        if (['words', 'later'].includes(node.expression.text)) {
          const only = node.arguments.slice(1).map((name) => name.text)
          if (first) visit(first, only.length ? only : true)
          return
        }
      } else if (
        table &&
        ts.isStringLiteralLike(node) &&
        !(ts.isPropertyAssignment(node.parent) && node.parent.name === node) &&
        (table === true || (ts.isPropertyAssignment(node.parent) && table.includes(node.parent.name.text))) &&
        (real.has(node.text) || (!raw.test(node.text) && !ids.has(node.text)))
      )
        keep(node, node.text)
      ts.forEachChild(node, (child) => visit(child, table))
    }
    visit(file, false)
  }
  // Nazwy surowców i funduszy są w pliku, z którego korzysta też serwer kursów.
  const { xyz, etf, funds } = JSON.parse(
    readFileSync(new URL('../api/instruments.json', import.meta.url), 'utf8'),
  )
  for (const [name] of [xyz, etf, funds].flatMap(Object.values))
    if (!found.has(name)) found.set(name, 'instruments.json')
  for (const unit of units) found.set(unit, 'jednostki')
  return found
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { default: book } = await import('../src/lang/en.ts')
  const all = texts()
  const gaps = [...all].filter(([text]) => !(text in book))
  for (const [text, where] of gaps) console.log(where + '\t' + JSON.stringify(text))
  console.error(
    `teksty: ${all.size}, bez tłumaczenia: ${gaps.length}, nieużywane: ${Object.keys(book).filter((text) => !all.has(text)).length}`,
  )
}
