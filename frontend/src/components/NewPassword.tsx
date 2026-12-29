import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { whatsAppLink } from '../lib/site'

type Props = { name: string; email: string; phone: string; password: string }

/** Password awal hanya ada di layar ini. Setelah halaman ditutup, tidak bisa dilihat lagi. */
export function NewPassword({ name, email, phone, password }: Props) {
  const [copied, setCopied] = useState(false)
  const message = `Halo ${name}, akun Kosduls kamu sudah siap.\n\nMasuk di: ${location.origin}/masuk\nEmail: ${email}\nPassword awal: ${password}\n\nKamu akan diminta membuat password sendiri saat pertama masuk.`
  const chat = whatsAppLink(message, phone)
  const Icon = copied ? Check : Copy

  return (
    <div className="rounded-card bg-sky-soft p-6">
      <h2 className="text-lg font-semibold">Password awal untuk {name}</h2>
      <p className="mt-1 leading-relaxed text-muted">Kirim sekarang. Setelah halaman ini ditutup, password tidak bisa dilihat lagi.</p>
      <p className="mt-4 text-2xl font-semibold tracking-wide select-all">{password}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(message).then(() => setCopied(true))}
          className="flex min-h-11 items-center gap-2 rounded-control bg-white px-5 text-sm font-semibold"
        >
          <Icon className="size-4" aria-hidden="true" />
          {copied ? 'Tersalin' : 'Salin pesan'}
        </button>
        {chat && (
          <a href={chat} target="_blank" rel="noreferrer" className="flex min-h-11 items-center rounded-control bg-ink px-5 text-sm font-semibold text-white">
            Kirim lewat WhatsApp
          </a>
        )}
      </div>
    </div>
  )
}
