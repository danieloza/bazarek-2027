import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import '@fontsource/anton/400.css'
import '@fontsource-variable/manrope'
import '@fontsource-variable/outfit'
import '@fontsource/space-mono/400.css'
import './styles.css'
import App from './App'

const root = createRoot(document.getElementById('root')!)
// Sekcje muszą istnieć, zanim przeglądarka skończy wczytywać stronę: wtedy sama
// przewija do #ranking z adresu i przywraca pozycję po odświeżeniu.
flushSync(() => root.render(<App />))
