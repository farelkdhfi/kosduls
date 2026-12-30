import { useState } from 'react'
import { useProperties } from './admin'
import { useSettings } from './tenancy'

export type SetupStep = { title: string; text: string; to: string; done: boolean }

const hiddenKey = 'kosduls-persiapan-disembunyikan'

/** Yang perlu diisi sekali sebelum website siap dipakai. Kosong selama datanya belum lengkap diterima. */
export function useSetupSteps(): SetupStep[] | undefined {
  const { data: settings } = useSettings()
  const { data: properties } = useProperties()
  if (!settings || !properties) return undefined
  const empty = properties.find((p) => p.unit_count === 0)
  const hidden = properties.find((p) => !p.is_published)
  return [
    { title: 'Tambahkan kos atau kontrakan', text: 'Nama, alamat, dan titiknya di peta.', to: '/admin/properti/baru', done: properties.length > 0 },
    {
      title: 'Isi kamar atau rumahnya',
      text: empty ? `${empty.name} belum punya isi.` : 'Harga, fasilitas, dan foto.',
      to: empty ? `/admin/properti/${empty.id}/unit/baru` : '/admin/unit',
      done: properties.length > 0 && !empty,
    },
    { title: 'Isi nomor WhatsApp', text: 'Supaya calon penyewa bisa langsung bertanya.', to: '/admin/pengaturan', done: settings.whatsapp !== '' },
    { title: 'Isi nomor rekening', text: 'Tampil ke penyewa dan ikut di pesan pengingat.', to: '/admin/pengaturan', done: settings.bank_account_number !== '' },
    {
      title: 'Tampilkan di website',
      text: hidden ? `${hidden.name} belum terlihat pengunjung.` : 'Pengunjung bisa mencari dan mengajukan survei.',
      to: hidden ? `/admin/properti/${hidden.id}` : '/admin/unit',
      done: properties.length > 0 && !hidden,
    },
  ]
}

/** Pilihan menyembunyikan hanya berlaku di perangkat ini. */
export function useSetupHidden() {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(hiddenKey) === 'ya'
    } catch {
      return false
    }
  })
  const hide = () => {
    setHidden(true)
    try {
      localStorage.setItem(hiddenKey, 'ya')
    } catch {
      // Penyimpanan browser dimatikan. Daftarnya muncul lagi di kunjungan berikutnya.
    }
  }
  return { hidden, hide }
}
