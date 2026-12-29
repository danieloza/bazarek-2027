import { assets } from './market'

const ids = new Map(
  assets.filter((a) => a.market === 'xyz').map((a) => [`xyz:${a.id.slice(2)}`, a.id] as const),
)

// Strumień środków ofert, tak jak midPx w migawce na serwerze. Nie używamy ostatniej
// transakcji jako bieżącej ceny, bo na mniej płynnych kontraktach może być sprzed wielu minut.
export function followContracts(
  update: (id: string, price: number, prev: number) => void,
  notify: () => void,
) {
  let socket: WebSocket | undefined,
    timer: ReturnType<typeof setTimeout>,
    delay = 1000,
    flush: ReturnType<typeof setTimeout> | undefined
  function connect() {
    const ws = (socket = new WebSocket('wss://api.hyperliquid.xyz/ws'))
    function retry() {
      if (socket !== ws) return
      socket = undefined
      clearTimeout(timer)
      ws.close()
      timer = setTimeout(connect, delay)
      delay = Math.min(delay * 2, 30000)
    }
    const watch = () => {
      clearTimeout(timer)
      timer = setTimeout(retry, 25000)
    }
    watch()
    ws.onclose = ws.onerror = retry
    ws.onopen = () => {
      for (const coin of ids.keys())
        ws.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'activeAssetCtx', coin } }))
    }
    ws.onmessage = ({ data }) => {
      if (socket !== ws) return
      let message
      try {
        message = JSON.parse(data)
      } catch {
        return
      }
      if (message?.channel !== 'activeAssetCtx') return
      const id = ids.get(message.data?.coin)
      const price = Number(message.data?.ctx?.midPx),
        prev = Number(message.data?.ctx?.prevDayPx)
      if (!id || ![price, prev].every((p) => p > 0 && Number.isFinite(p))) return
      delay = 1000
      watch()
      update(id, price, prev)
      // Wiadomości z jednej sekundy przychodzą seriami. Przerysuj listę raz na serię.
      flush ??= setTimeout(() => {
        flush = undefined
        notify()
      }, 100)
    }
  }
  connect()
  return () => {
    clearTimeout(timer)
    clearTimeout(flush)
    const old = socket
    socket = undefined
    old?.close()
  }
}
