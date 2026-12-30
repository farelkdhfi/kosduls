import type { LucideIcon } from 'lucide-react'
import { ChartColumn, House, Inbox, KeyRound, LayoutGrid, ReceiptText, Settings, Users, Wallet, Wrench } from 'lucide-react'
import type { Summary } from './reports'

/** Jumlah yang menunggu pemilik, tampil di sebelah nama menu. */
type Count = (summary: Summary) => number
export type NavTab = { to: string; label: string; count?: Count }
export type NavItem = {
  to: string
  label: string
  /** Nama pendek untuk menu di bawah layar HP. */
  short?: string
  icon: LucideIcon
  /** Halaman lain yang masih bagian dari menu ini. */
  inside?: string[]
  /** Halaman yang dipilih lewat tab di atas isi halaman. */
  tabs?: NavTab[]
}

export const publicNav = [
  { to: '/cari?tipe=kos', label: 'Kos' },
  { to: '/cari?tipe=kontrakan', label: 'Kontrakan' },
  { to: '/tanya-jawab', label: 'Tanya jawab' },
]

// Empat yang pertama tampil di bawah layar HP, sisanya di tombol Menu.
export const adminNav: NavItem[] = [
  { to: '/admin', label: 'Beranda', icon: House },
  {
    to: '/admin/tagihan',
    label: 'Tagihan',
    icon: ReceiptText,
    tabs: [
      { to: '/admin/tagihan', label: 'Tagihan', count: (s) => s.overdue_count },
      { to: '/admin/pembayaran', label: 'Bukti transfer', count: (s) => s.pending_payments },
    ],
  },
  { to: '/admin/unit', label: 'Kamar dan rumah', short: 'Kamar', icon: LayoutGrid, inside: ['/admin/properti'] },
  { to: '/admin/penyewa', label: 'Penyewa', icon: Users },
  {
    to: '/admin/permintaan',
    label: 'Kotak masuk',
    icon: Inbox,
    tabs: [
      { to: '/admin/permintaan', label: 'Survei dan booking', count: (s) => s.new_inquiries },
      { to: '/admin/keluhan', label: 'Keluhan', count: (s) => s.new_complaints },
    ],
  },
  { to: '/admin/pengeluaran', label: 'Pengeluaran', icon: Wallet },
  { to: '/admin/laporan', label: 'Laporan', icon: ChartColumn },
  {
    to: '/admin/pengaturan',
    label: 'Pengaturan',
    icon: Settings,
    tabs: [
      { to: '/admin/pengaturan', label: 'Umum' },
      { to: '/admin/tampilan', label: 'Tampilan beranda' },
      { to: '/admin/akun', label: 'Akun' },
      { to: '/admin/aktivitas', label: 'Riwayat aktivitas' },
    ],
  },
]

export const tenantNav: NavItem[] = [
  { to: '/penyewa', label: 'Hunian saya', icon: House },
  { to: '/penyewa/tagihan', label: 'Tagihan', icon: ReceiptText },
  { to: '/penyewa/keluhan', label: 'Keluhan', icon: Wrench },
  { to: '/penyewa/akun', label: 'Akun', icon: KeyRound },
]

const under = (path: string, page: string) => path === page || path.startsWith(`${page}/`)

/** Menu yang sedang dibuka. Item pertama adalah beranda, jadi hanya cocok kalau alamatnya persis. */
export function activeItem(nav: NavItem[], path: string) {
  return nav.find((item, i) => (i === 0 ? path === item.to : [item.to, ...(item.inside ?? []), ...(item.tabs ?? []).map((t) => t.to)].some((page) => under(path, page))))
}

export const countOf = (item: NavItem, summary: Summary | undefined) => (summary ? (item.tabs ?? []).reduce((total, tab) => total + (tab.count?.(summary) ?? 0), 0) : 0)
