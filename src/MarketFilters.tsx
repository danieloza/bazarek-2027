import { useMemo } from 'react'
import { Globe2, Layers } from 'lucide-react'
import { countriesFor, countryName, Flag } from './countries'
import { FilterMenu } from './FilterMenu'
import { INDEX, kinds, kindsFor } from './kinds'
import type { Stock } from './model'
import { locale, tr } from './lang'

export type Filters = { country: string; kind: number }
export const noFilters: Filters = { country: '', kind: 0 }

const byCountry = (word: string) => {
  const codes = countriesFor(word)
  return (id: string) => codes.has(id)
}
const byKind = (word: string) => {
  const ids = kindsFor(word)
  return (id: string) => ids.has(+id)
}

// Kraj i branża zawężają się nawzajem: po wyborze Japonii branże liczą już tylko japońskie spółki.
export function MarketFilters({
  items,
  local,
  value: { country, kind },
  change,
}: {
  items: Stock[]
  // Na GPW jest jeden kraj, więc zostaje sama branża.
  local: boolean
  value: Filters
  change: (filters: Filters) => void
}) {
  const [countries, perKind] = useMemo(() => {
    const places = new Map<string, number>()
    const types = new Map<number, number>()
    for (const s of items) {
      if (!kind || s.kind === kind) places.set(s.country, (places.get(s.country) ?? 0) + 1)
      if (s.kind && (!country || s.country === country)) types.set(s.kind, (types.get(s.kind) ?? 0) + 1)
    }
    return [places, types]
  }, [items, country, kind])
  const inCountry = useMemo(
    () => (country ? items.filter((s) => s.country === country).length : items.length),
    [items, country],
  )
  return (
    <div className="pick-filters">
      {!local && (
        <FilterMenu
          name={tr('Kraj')}
          list={tr('Kraje')}
          all={tr('Wszystkie kraje')}
          icon={<Globe2 size={15} />}
          hint={tr('Kraj, np. Japonia')}
          none={tr('Nie mamy spółek z takiego kraju.')}
          value={country}
          total={[...countries.values()].reduce((sum, n) => sum + n, 0)}
          options={[...countries]
            .map(([id, count]) => ({ id, name: countryName(id), count, mark: <Flag code={id} /> }))
            .sort((a, b) => a.name.localeCompare(b.name, locale()))}
          match={byCountry}
          choose={(id) => change({ country: id, kind })}
        />
      )}
      <FilterMenu
        name={tr('Branża')}
        list={tr('Branże')}
        all={tr('Wszystkie branże')}
        icon={<Layers size={15} />}
        hint={tr('Branża, np. gry albo leki')}
        none={tr('Nie mamy takiej branży.')}
        value={kind ? String(kind) : ''}
        total={inCountry}
        options={kinds
          .filter(({ id }) => id !== INDEX && perKind.has(id))
          .map(({ id, name, icon: Icon }) => ({
            id: String(id),
            name,
            count: perKind.get(id)!,
            mark: <Icon size={15} />,
          }))}
        match={byKind}
        choose={(id) => change({ country, kind: +id })}
      />
    </div>
  )
}
