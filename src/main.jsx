import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Public Sans, served with the app. Only the alphabets a page uses are downloaded.
import '@fontsource-variable/public-sans/wght.css'
import './index.css'
// The phone layout's rules, after the shared ones they build on
import './mobile.css'
import './mobile-tasks.css'
import './mobile-sheets.css'
import './mobile-calendar.css'
import './mobile-profile.css'
import App from './App.jsx'
import HomeScreenGate from './HomeScreenGate.jsx'

// A tab or home-screen app left open keeps running the build it first loaded, which can
// silently miss fixes (including sync). When the app returns to the foreground, check whether
// a newer build has been deployed and reload into it.
const currentBundle = document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src')
if (currentBundle) {
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}index.html`, { cache: 'no-store' })
      if (response.ok && !(await response.text()).includes(currentBundle)) window.location.reload()
    } catch {
      // Offline: try again next time
    }
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HomeScreenGate>
      <App />
    </HomeScreenGate>
  </StrictMode>,
)
