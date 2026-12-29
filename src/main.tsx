import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import '@fontsource/anton/400.css'
import '@fontsource-variable/manrope'
import '@fontsource-variable/outfit'
import '@fontsource/space-mono/400.css'
import './styles.css'
import App from './App'
import { listenIn } from './lang/choose'

const root = createRoot(document.getElementById('root')!)
// Sekcje muszą istnieć, zanim przeglądarka skończy wczytywać stronę: wtedy sama
// przewija do #ranking z adresu i przywraca pozycję po odświeżeniu. Polska strona nie czeka na słownik.
void listenIn().then(() => {
  const late = document.readyState === 'complete'
  flushSync(() => root.render(<App />))
  // Kto czekał na słownik dłużej niż przeglądarka na stronę, tego do sekcji z adresu przewijamy sami.
  if (late) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
})
