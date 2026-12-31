import { createRoot } from 'react-dom/client'
import App from './App'
import { initAnalytics } from './analytics'
import './styles.css'

initAnalytics(import.meta.env.VITE_UMAMI_WEBSITE_ID)
createRoot(document.getElementById('root')!).render(<App />)
