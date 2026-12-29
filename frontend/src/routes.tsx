import type { RouteObject } from 'react-router'
import { AccountLayout } from './layouts/AccountLayout'
import { PublicLayout } from './layouts/PublicLayout'
import { adminNav, tenantNav } from './lib/navigation'
import { CrashPage, NotFoundPage } from './pages/ErrorPages'
import { FaqPage } from './pages/FaqPage'
import { HomePage } from './pages/HomePage'
import { SearchPage } from './pages/SearchPage'
import { UnitPage } from './pages/UnitPage'
import { UpcomingPage } from './pages/UpcomingPage'

// Halaman /admin dan /penyewa belum dijaga login. Penjagaannya dibuat di tahap 3.
export const routes: RouteObject[] = [
  {
    errorElement: <CrashPage />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'cari', element: <SearchPage /> },
          { path: 'hunian/:slug', element: <UnitPage /> },
          { path: 'tanya-jawab', element: <FaqPage /> },
          { path: 'masuk', element: <UpcomingPage title="Masuk" stage={3} inShell /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      {
        path: 'admin',
        element: <AccountLayout nav={adminNav} label="Menu pemilik" />,
        children: [
          { index: true, element: <UpcomingPage title="Ringkasan" stage={7} /> },
          { path: 'properti', element: <UpcomingPage title="Properti" stage={4} /> },
          { path: 'permintaan', element: <UpcomingPage title="Permintaan" stage={5} /> },
          { path: 'penyewa', element: <UpcomingPage title="Penyewa" stage={5} /> },
          { path: 'tagihan', element: <UpcomingPage title="Tagihan" stage={6} /> },
          { path: 'pembayaran', element: <UpcomingPage title="Bukti bayar" stage={6} /> },
          { path: 'keluhan', element: <UpcomingPage title="Keluhan" stage={8} /> },
          { path: 'pengeluaran', element: <UpcomingPage title="Pengeluaran" stage={7} /> },
          { path: 'laporan', element: <UpcomingPage title="Laporan" stage={7} /> },
          { path: 'aktivitas', element: <UpcomingPage title="Aktivitas" stage={7} /> },
        ],
      },
      {
        path: 'penyewa',
        element: <AccountLayout nav={tenantNav} label="Menu penyewa" />,
        children: [
          { index: true, element: <UpcomingPage title="Hunian saya" stage={8} /> },
          { path: 'tagihan', element: <UpcomingPage title="Tagihan" stage={8} /> },
          { path: 'keluhan', element: <UpcomingPage title="Keluhan" stage={8} /> },
        ],
      },
    ],
  },
]
