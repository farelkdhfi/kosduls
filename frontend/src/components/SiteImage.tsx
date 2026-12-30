import { useState } from 'react'
import { useSite, type SiteSlot } from '../lib/catalog'
import { KontrakanIllustration, KosIllustration } from './illustrations'

/** Gambar beranda dari pemilik, atau ilustrasi kalau belum diganti dan kalau gagal dimuat. */
export function SiteImage({ slot, className }: { slot: SiteSlot; className: string }) {
  const { data, isPending, failureCount } = useSite()
  const [broken, setBroken] = useState<string>()
  const url = data?.images?.[slot]

  // Selama belum pasti, tempatnya dikosongkan supaya ilustrasi tidak berkedip sebelum foto muncul.
  if (isPending && failureCount === 0) return <div className={`${className} bg-line/50`} />
  if (url && url !== broken) {
    return <img src={url} alt={slot === 'utama' ? 'Kos dan kontrakan yang disewakan' : ''} onError={() => setBroken(url)} className={`${className} object-cover`} />
  }
  const Art = slot === 'kontrakan' ? KontrakanIllustration : KosIllustration
  return <Art title={slot === 'utama' ? 'Bangunan kos dua lantai dengan satu pintu kamar terbuka' : undefined} className={className} />
}
