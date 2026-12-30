import { Navigate, type RouteObject } from 'react-router'
import { RequireRole } from './components/RequireRole'
import { AccountLayout } from './layouts/AccountLayout'
import { PublicLayout } from './layouts/PublicLayout'
import { adminNav, tenantNav } from './lib/navigation'
import { AccountPage } from './pages/AccountPage'
import { CrashPage, LoadingPage, NotFoundPage } from './pages/ErrorPages'
import { FaqPage } from './pages/FaqPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { SearchPage } from './pages/SearchPage'
import { UnitPage } from './pages/UnitPage'

// Kode halaman pemilik dan penyewa baru diunduh saat dibuka, jadi pengunjung
// biasa tidak ikut mengunduhnya.
type AdminPages = typeof import('./pages/admin')
type TenantPages = typeof import('./pages/tenant')
const admin = (name: keyof AdminPages) => async () => ({ Component: (await import('./pages/admin'))[name] })
const tenant = (name: keyof TenantPages) => async () => ({ Component: (await import('./pages/tenant'))[name] })

export const routes: RouteObject[] = [
  {
    errorElement: <CrashPage />,
    hydrateFallbackElement: <LoadingPage />,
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
          { index: true, lazy: admin('SummaryPage') },
          // Daftar properti digabung ke halaman ini. Alamat lamanya tetap bisa dibuka.
          { path: 'properti', element: <Navigate to="/admin/unit" replace /> },
          { path: 'properti/baru', lazy: admin('PropertyFormPage') },
          { path: 'properti/:propertyId', lazy: admin('PropertyPage') },
          { path: 'properti/:propertyId/ubah', lazy: admin('PropertyFormPage') },
          { path: 'properti/:propertyId/unit/baru', lazy: admin('UnitFormPage') },
          { path: 'properti/:propertyId/unit/:unitId', lazy: admin('UnitFormPage') },
          { path: 'unit', lazy: admin('UnitsPage') },
          { path: 'permintaan', lazy: admin('InquiriesPage') },
          { path: 'penyewa', lazy: admin('TenantsPage') },
          { path: 'penyewa/baru', lazy: admin('NewTenantPage') },
          { path: 'penyewa/:tenantId', lazy: admin('TenantPage') },
          { path: 'tampilan', lazy: admin('AppearancePage') },
          { path: 'pengaturan', lazy: admin('SettingsPage') },
          { path: 'tagihan', lazy: admin('InvoicesPage') },
          { path: 'pembayaran', lazy: admin('PaymentsPage') },
          { path: 'keluhan', lazy: admin('ComplaintsPage') },
          { path: 'pengeluaran', lazy: admin('ExpensesPage') },
          { path: 'laporan', lazy: admin('ReportsPage') },
          { path: 'aktivitas', lazy: admin('ActivityPage') },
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
          { index: true, lazy: tenant('MyHomePage') },
          { path: 'tagihan', lazy: tenant('MyInvoicesPage') },
          { path: 'keluhan', lazy: tenant('MyComplaintsPage') },
        ],
      },
    ],
  },
]
