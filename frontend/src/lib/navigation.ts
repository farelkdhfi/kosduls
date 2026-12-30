import type { LucideIcon } from 'lucide-react'
import { Activity, CalendarCheck, ChartColumn, House, Image, LayoutDashboard, ReceiptText, Table2, Users, Wallet, Wrench, Building2, FileCheck, Settings } from 'lucide-react'

export type NavItem = { to: string; label: string; icon: LucideIcon }

export const publicNav = [
  { to: '/cari?tipe=kos', label: 'Kos' },
  { to: '/cari?tipe=kontrakan', label: 'Kontrakan' },
  { to: '/tanya-jawab', label: 'Tanya jawab' },
]

export const adminNav: NavItem[] = [
  { to: '/admin', label: 'Ringkasan', icon: LayoutDashboard },
  { to: '/admin/properti', label: 'Properti', icon: Building2 },
  { to: '/admin/unit', label: 'Data unit', icon: Table2 },
  { to: '/admin/permintaan', label: 'Permintaan', icon: CalendarCheck },
  { to: '/admin/penyewa', label: 'Penyewa', icon: Users },
  { to: '/admin/tagihan', label: 'Tagihan', icon: ReceiptText },
  { to: '/admin/pembayaran', label: 'Bukti bayar', icon: FileCheck },
  { to: '/admin/keluhan', label: 'Keluhan', icon: Wrench },
  { to: '/admin/pengeluaran', label: 'Pengeluaran', icon: Wallet },
  { to: '/admin/laporan', label: 'Laporan', icon: ChartColumn },
  { to: '/admin/aktivitas', label: 'Aktivitas', icon: Activity },
  { to: '/admin/tampilan', label: 'Tampilan beranda', icon: Image },
  { to: '/admin/pengaturan', label: 'Pengaturan', icon: Settings },
]

export const tenantNav: NavItem[] = [
  { to: '/penyewa', label: 'Hunian saya', icon: House },
  { to: '/penyewa/tagihan', label: 'Tagihan', icon: ReceiptText },
  { to: '/penyewa/keluhan', label: 'Keluhan', icon: Wrench },
]
