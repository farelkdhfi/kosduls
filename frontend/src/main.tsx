import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { WakingNotice } from './components/WakingNotice'
import { createQueryClient } from './lib/queryClient'
import { reloadAfterDeploy } from './lib/reload'
import { routes } from './routes'
import './styles/index.css'

window.addEventListener('vite:preloadError', reloadAfterDeploy)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={createBrowserRouter(routes)} />
      <WakingNotice />
    </QueryClientProvider>
  </StrictMode>,
)
