const url = 'https://api.skinport.com/v1/items?app_id=730&currency=PLN'
const wearCodes = {
  'Factory New': 'FN',
  'Minimal Wear': 'MW',
  'Field-Tested': 'FT',
  'Well-Worn': 'WW',
  'Battle-Scarred': 'BS',
}

function selectPrices(catalog, offers) {
  const wanted = new Map(catalog.map(([name, , , wear]) => [name, wear || '']))
  const prices = Object.create(null)
  for (const offer of offers) {
    const [base, wear = ''] = offer.market_hash_name.split(/ \((?=[^)]+\)$)/)
    const name = base.replace(/^★ /, '').replace(' | ', ' · ') + (offer.version ? ' ' + offer.version : '')
    if (!wanted.has(name) || wanted.get(name) !== (wearCodes[wear.slice(0, -1)] ?? '')) continue
    if (offer.quantity > 0 && Number.isFinite(offer.min_price) && offer.min_price > 0)
      prices[name] = Math.min(prices[name] ?? Infinity, offer.min_price)
  }
  return prices
}

function createSkinPricesHandler(catalog) {
  let pending
  let snapshot
  const refresh = async () => {
    const response = await fetch(url, {
      headers: { 'Accept-Encoding': 'br' },
      signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) throw new Error('Skinport ' + response.status)
    const prices = selectPrices(catalog, await response.json())
    if (Object.keys(prices).length === 0) throw new Error('Empty Skinport catalog')
    return { at: Date.now(), prices }
  }
  return async (request, response) => {
    if (request.method !== 'GET') {
      response.writeHead(405, { Allow: 'GET' }).end()
      return
    }
    try {
      if (!snapshot || Date.now() - snapshot.at >= 600_000) {
        pending ??= refresh().finally(() => { pending = undefined })
        snapshot = await pending
      }
      response.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=120, s-maxage=600, stale-while-revalidate=120',
      }).end(JSON.stringify(snapshot))
    } catch {
      response.writeHead(503, { 'Cache-Control': 'no-store' }).end()
    }
  }
}

module.exports = { createSkinPricesHandler, selectPrices }
