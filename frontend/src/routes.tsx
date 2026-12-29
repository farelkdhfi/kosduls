import type { RouteObject } from 'react-router'
import { RequireRole } from './components/RequireRole'
import { AccountLayout } from './layouts/AccountLayout'
import { PublicLayout } from './layouts/PublicLayout'
import { adminNav, tenantNav } from './lib/navigation'
import { AccountPage } from './pages/AccountPage'
import { ActivityPage } from './pages/admin/ActivityPage'
import { ComplaintsPage } from './pages/admin/ComplaintsPage'
import { ExpensesPage } from './pages/admin/ExpensesPage'
import { InquiriesPage } from './pages/admin/InquiriesPage'
import { InvoicesPage } from './pages/admin/InvoicesPage'
import { NewTenantPage } from './pages/admin/NewTenantPage'
import { PaymentsPage } from './pages/admin/PaymentsPage'
import { PropertiesPage } from './pages/admin/PropertiesPage'
import { PropertyFormPage } from './pages/admin/PropertyFormPage'
import { PropertyPage } from './pages/admin/PropertyPage'
import { ReportsPage } from './pages/admin/ReportsPage'
import { SettingsPage } from './pages/admin/SettingsPage'
import { SummaryPage } from './pages/admin/SummaryPage'
import { TenantPage } from './pages/admin/TenantPage'
import { TenantsPage } from './pages/admin/TenantsPage'
import { UnitFormPage } from './pages/admin/UnitFormPage'
import { CrashPage, NotFoundPage } from './pages/ErrorPages'
import { FaqPage } from './pages/FaqPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { MyComplaintsPage } from './pages/tenant/MyComplaintsPage'
import { MyHomePage } from './pages/tenant/MyHomePage'
import { MyInvoicesPage } from './pages/tenant/MyInvoicesPage'
import { SearchPage } from './pages/SearchPage'
import { UnitPage } from './pages/UnitPage'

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
          { index: true, element: <SummaryPage /> },
          { path: 'properti', element: <PropertiesPage /> },
          { path: 'properti/baru', element: <PropertyFormPage /> },
          { path: 'properti/:propertyId', element: <PropertyPage /> },
          { path: 'properti/:propertyId/ubah', element: <PropertyFormPage /> },
          { path: 'properti/:propertyId/unit/baru', element: <UnitFormPage /> },
          { path: 'properti/:propertyId/unit/:unitId', element: <UnitFormPage /> },
          { path: 'permintaan', element: <InquiriesPage /> },
          { path: 'penyewa', element: <TenantsPage /> },
          { path: 'penyewa/baru', element: <NewTenantPage /> },
          { path: 'penyewa/:tenantId', element: <TenantPage /> },
          { path: 'pengaturan', element: <SettingsPage /> },
          { path: 'tagihan', element: <InvoicesPage /> },
          { path: 'pembayaran', element: <PaymentsPage /> },
          { path: 'keluhan', element: <ComplaintsPage /> },
          { path: 'pengeluaran', element: <ExpensesPage /> },
          { path: 'laporan', element: <ReportsPage /> },
          { path: 'aktivitas', element: <ActivityPage /> },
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
          { index: true, element: <MyHomePage /> },
          { path: 'tagihan', element: <MyInvoicesPage /> },
          { path: 'keluhan', element: <MyComplaintsPage /> },
        ],
      },
    ],
  },
]
