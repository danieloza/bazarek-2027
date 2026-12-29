import { useEffect, useState } from 'react'
import { locale, tr } from './lang'

// Konkretne wydania, bez mieszania wycen Alpha i Unlimited.
const exactPrints: Record<string, string> = {
  'Ancestral Recall · Alpha': '70e7ddf2-5604-41e7-bb9d-ddd03d3e9d0b',
  'Black Lotus · Alpha': 'b0faa7f2-b547-42c4-a810-839da50dadfe',
  'Mox Sapphire · Alpha': '82da0972-b17b-4600-9efd-e9430a0db04b',
  'Mox Emerald · Unlimited': 'a4db5af2-9caf-4493-b340-6d64021139e2',
  'Mox Jet · Unlimited': '70d6c02e-0f48-4fb0-94f3-1fc92ee1814f',
  'Mox Sapphire · Unlimited': 'f7d82f1d-631e-4668-9d10-7bf0ee515267',
}
const illustrator = 'Pikachu · Illustrator'

export function hasCardReference(name: string) {
  return name === illustrator || Object.hasOwn(exactPrints, name)
}

export function CardPrice({ name }: { name: string }) {
  return name === illustrator ? (
    <div className="wild-price">
      <strong>{tr('16 492 000 USD')}</strong>{' '}
      <a
        href="https://www.guinnessworldrecords.com/news/2026/2/logan-pauls-rare-pokemon-card-becomes-most-expensive-ever-sold-in-record-setting-auction"
        target="_blank"
        rel="noopener noreferrer"
      >
        {tr('Aukcja Goldin · egzemplarz PSA 10 · 16.02.2026 ↗')}
      </a>
    </div>
  ) : (
    <ScryfallPrice key={name} id={exactPrints[name]} />
  )
}

function ScryfallPrice({ id }: { id: string }) {
  const [value, setValue] = useState<number | null | undefined>()
  useEffect(() => {
    let active = true
    fetch('https://api.scryfall.com/cards/' + id, { signal: AbortSignal.timeout(8000) })
      .then(async (response) => {
        if (!response.ok) throw new Error('Scryfall')
        const eur = Number((await response.json()).prices?.eur)
        if (active) setValue(Number.isFinite(eur) && eur > 0 ? eur : null)
      })
      .catch(() => {
        if (active) setValue(null)
      })
    return () => {
      active = false
    }
  }, [id])
  return (
    <div className="wild-price">
      <strong>
        {value
          ? value.toLocaleString(locale(), { style: 'currency', currency: 'EUR' })
          : value === null
            ? tr('Brak wyceny')
            : tr('Pobieram wycenę…')}
      </strong>{' '}
      <a href={'https://scryfall.com/search?q=uuid%3A' + id} target="_blank" rel="noopener noreferrer">
        {tr('Wycena Scryfall ↗')}
      </a>
    </div>
  )
}
