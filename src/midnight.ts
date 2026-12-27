// Północ pierwszego dnia miesiąca w Polsce. Od kwietnia do października obowiązuje czas letni.
export const midnight = (year: number, month: number) =>
  Date.parse(`${year}-${String(month).padStart(2, '0')}-01T00:00:00+0${month > 3 && month < 11 ? 2 : 1}:00`)
