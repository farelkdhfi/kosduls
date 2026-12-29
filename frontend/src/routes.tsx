import type { RouteObject } from 'react-router'
import { RequireRole } from './components/RequireRole'
import { AccountLayout } from './layouts/AccountLayout'
import { PublicLayout } from './layouts/PublicLayout'
import { adminNav, tenantNav } from './lib/navigation'
import { AccountPage } from './pages/AccountPage'
import { PropertiesPage } from './pages/admin/PropertiesPage'
import { PropertyFormPage } from './pages/admin/PropertyFormPage'
import { PropertyPage } from './pages/admin/PropertyPage'
import { UnitFormPage } from './pages/admin/UnitFormPage'
import { CrashPage, NotFoundPage } from './pages/ErrorPages'
import { FaqPage } from './pages/FaqPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { SearchPage } from './pages/SearchPage'
import { UnitPage } from './pages/UnitPage'
import { UpcomingPage } from './pages/UpcomingPage'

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
          { path: 'masuk', element: <LoginPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      {
        path: 'admin',
        element: (
          <RequireRole role="owner">
            <AccountLayout nav={adminNav} label="Menu pemilik" />
          </RequireRole>
        ),
        children: [
          { path: 'akun', element: <AccountPage /> },
          { index: true, element: <UpcomingPage title="Ringkasan" stage={7} /> },
          { path: 'properti', element: <PropertiesPage /> },
          { path: 'properti/baru', element: <PropertyFormPage /> },
          { path: 'properti/:propertyId', element: <PropertyPage /> },
          { path: 'properti/:propertyId/ubah', element: <PropertyFormPage /> },
          { path: 'properti/:propertyId/unit/baru', element: <UnitFormPage /> },
          { path: 'properti/:propertyId/unit/:unitId', element: <UnitFormPage /> },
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
        element: (
          <RequireRole role="tenant">
            <AccountLayout nav={tenantNav} label="Menu penyewa" />
          </RequireRole>
        ),
        children: [
          { path: 'akun', element: <AccountPage /> },
          { index: true, element: <UpcomingPage title="Hunian saya" stage={8} /> },
          { path: 'tagihan', element: <UpcomingPage title="Tagihan" stage={8} /> },
          { path: 'keluhan', element: <UpcomingPage title="Keluhan" stage={8} /> },
        ],
      },
    ],
  },
]
