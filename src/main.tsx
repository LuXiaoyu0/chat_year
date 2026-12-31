import { createRoot } from 'react-dom/client'
import App from './App'
import { initAnalytics } from './analytics'
import { consumeSharedReportParam } from './share'
import './styles.css'

const cleanUrl = `${window.location.pathname}${window.location.search}`
const initialSharedReport = consumeSharedReportParam(
  window.location.hash,
  (url) => window.history.replaceState(null, '', url),
  cleanUrl,
)

initAnalytics(import.meta.env.VITE_BAIDU_TONGJI_ID)
createRoot(document.getElementById('root')!).render(
  <App initialSharedReport={initialSharedReport} />,
)
