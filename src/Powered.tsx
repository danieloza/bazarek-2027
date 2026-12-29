import './powered.css'
import { tr } from './lang'

export const PORTFOLIO = 'https://danieloza.vercel.app/'
// Znak DANIELOZA z portfolio. Ścieżka jest osobno, bo rysuje ją też karta gracza.
export const studioMark =
  'M8 3h18c10 0 15.5 6.7 12.5 14.8C35.7 25.3 30 29 20 29H2l3.2-8h16.2c4 0 7.3-1.6 8.7-5s-.5-5.3-4.9-5.3H14.6L8 3Zm.2 9 6.8 7.1H2.9L5.7 12z'

export const Signature = () => (
  <>
    {tr('powered by')}{' '}
    <svg viewBox="0 0 42 32" fill="currentColor" aria-hidden="true">
      <path d={studioMark} />
    </svg>
    <b>{tr('DANIELOZA')}</b>
  </>
)
export const Powered = () => (
  <a className="powered" href={PORTFOLIO} target="_blank" rel="noopener">
    <Signature />
  </a>
)
