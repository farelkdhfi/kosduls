import { X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { fieldErrors } from '../lib/api'
import type { UnitDetail } from '../lib/catalog'
import { addMonths, formatDate, today } from '../lib/dates'
import { useSendInquiry, type InquiryType } from '../lib/tenancy'
import { ChoiceGroup } from './ChoiceGroup'
import { FormError, SubmitButton, TextArea, TextField } from './form'

const options = [
  { value: 'survei', label: 'Lihat dulu' },
  { value: 'booking', label: 'Langsung booking' },
]

export function InquiryDialog({ unit }: { unit: UnitDetail }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  const send = useSendInquiry()
  const [type, setType] = useState<InquiryType>('survei')
  const errors = fieldErrors(send.error)
  const min = today()

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="min-h-12 rounded-control bg-ink px-5 font-semibold text-white transition-colors hover:bg-ink/85"
      >
        Ajukan survei atau booking
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={id}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto rounded-card bg-white p-6 text-ink backdrop:bg-ink/50 md:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={id} className="text-2xl font-medium tracking-tight">
            {send.isSuccess ? 'Permintaan terkirim' : `${unit.name}, ${unit.property.name}`}
          </h2>
          <button type="button" aria-label="Tutup" onClick={() => dialog.current?.close()} className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-control">
            <X aria-hidden="true" />
          </button>
        </div>

        {send.isSuccess ? (
          <p role="status" className="mt-4 leading-relaxed text-muted">
            Pemilik akan menghubungi {send.variables.phone} lewat WhatsApp untuk memastikan jadwal {formatDate(send.variables.preferred_date)}.
          </p>
        ) : (
          <form
            noValidate
            className="mt-6 grid gap-6"
            onSubmit={(e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              const text = (key: string) => String(form.get(key))
              send.mutate({ unit_slug: unit.slug, type, name: text('name'), phone: text('phone'), preferred_date: text('date'), message: text('message') })
            }}
          >
            <ChoiceGroup legend="Mau apa?" name="inquiry-type" value={type} options={options} onChange={(v) => setType(v as InquiryType)} />
            <TextField label="Nama" name="name" autoComplete="name" maxLength={100} error={errors.name} />
            <TextField label="Nomor WhatsApp" name="phone" type="tel" autoComplete="tel" error={errors.phone} />
            <TextField
              label={type === 'survei' ? 'Tanggal datang' : 'Tanggal mulai tinggal'}
              name="date"
              type="date"
              min={min}
              max={addMonths(min, 3)}
              error={errors.preferred_date}
            />
            <TextArea label="Pesan (boleh kosong)" name="message" rows={3} maxLength={1000} error={errors.message} />
            <FormError error={send.error} />
            <SubmitButton pending={send.isPending}>Kirim permintaan</SubmitButton>
            <p className="text-sm text-muted">Nama dan nomor kamu hanya dilihat pemilik.</p>
          </form>
        )}
      </dialog>
    </>
  )
}
