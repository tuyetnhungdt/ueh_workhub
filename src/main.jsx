import React from 'react'
import { createRoot } from 'react-dom/client'
import { StoreProvider } from './data/store.jsx'
import { ToastProvider } from './components/ui.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import App from './App.jsx'
import './styles.css'
import './views.css'
import './modules/workspace.css'
import './components/smartform.css'
import './mobile.css'

// Sau khi có bản web mới, tab đang mở có thể đòi file cũ không còn → tải lại trang một lần
window.addEventListener('vite:preloadError', (e) => {
  const last = +(sessionStorage.getItem('ueh_reload_at') || 0)
  if (Date.now() - last < 60000) return
  sessionStorage.setItem('ueh_reload_at', Date.now())
  e.preventDefault()
  window.location.reload()
})

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <StoreProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </StoreProvider>
  </ErrorBoundary>
)
