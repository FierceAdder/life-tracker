import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource-variable/albert-sans'
// Before the app: a screen's own styles must come after these to win over them.
import './ui/tokens.css'
import App from './app/App'

// /demo is the same app on sample data; as the router's basename, every link inside it stays inside it.
const demo = /^\/demo(\/|$)/.test(location.pathname)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={demo ? '/demo' : undefined}>
      <App demo={demo} />
    </BrowserRouter>
  </StrictMode>,
)
