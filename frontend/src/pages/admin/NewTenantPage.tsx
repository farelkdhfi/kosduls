import { CircleCheck } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'react-router'
import { AdminState, BackLink, Card, Empty } from '../../components/AdminState'
import { ButtonLink } from '../../components/ButtonLink'
import { EditForm } from '../../components/EditForm'
import { CheckField, TextField } from '../../components/form'
import { LeaseFields } from '../../components/LeaseForms'
import { NewPassword } from '../../components/NewPassword'
import { PageTitle } from '../../components/PageTitle'
import { fieldErrors } from '../../lib/api'
import { useLeaseDraft } from '../../lib/leaseDraft'
import { useAddTenant, useAvailableUnits, useSettings, useStartLease, type AvailableUnit, type Settings, type TenantInput } from '../../lib/tenancy'

/** Isi awal kalau halaman dibuka dari kamar yang kosong atau dari permintaan. */
type Prefill = { name?: string; phone?: string; unitId?: number } | null
type Done = { id: number; input: TenantInput; password: string | null; place: string }

export function NewTenantPage() {
  const [prefill, setPrefill] = useState(useLocation().state as Prefill)
  const units = useAvailableUnits()
  const settings = useSettings()
  const [done, setDone] = useState<Done>()
  const title = 'Isi penyewa baru'

  function again() {
    setPrefill(null)
    setDone(undefined)
  }
  if (done) return <Finished done={done} onAgain={again} />
  if (!units.data || !settings.data) {
    return (
      <AdminState
        title={title}
        error={units.error ?? settings.error}
        shape="form"
        onRetry={() => {
          void units.refetch()
          void settings.refetch()
        }}
      />
    )
  }
  return (
    <div className="max-w-3xl">
      <BackLink to="/admin/unit">Kamar dan rumah</BackLink>
      <PageTitle title={title}>Isi orangnya, lalu tempat dan sewanya. Semuanya disimpan sekaligus.</PageTitle>
      <div className="mt-8">
        {units.data.length === 0 ? (
          <Empty title="Semua sudah terisi" action={<ButtonLink to="/admin/unit">Lihat kamar dan rumah</ButtonLink>}>
            Belum ada tempat kosong untuk penyewa baru. Tambahkan kamar atau rumah dulu, atau akhiri sewa yang sudah selesai.
          </Empty>
        ) : (
          <TenantForm units={units.data} settings={settings.data} prefill={prefill} onDone={setDone} />
        )}
      </div>
    </div>
  )
}

type FormProps = { units: AvailableUnit[]; settings: Settings; prefill: Prefill; onDone: (done: Done) => void }

function TenantForm({ units, settings, prefill, onDone }: FormProps) {
  const add = useAddTenant()
  const start = useStartLease('')
  const draft = useLeaseDraft(units, settings, prefill?.unitId)
  const [account, setAccount] = useState(false)
  const [missing, setMissing] = useState<Record<string, string>>({})
  // Kalau orangnya sudah tersimpan tapi sewanya gagal, percobaan berikutnya tidak membuat orang yang sama dua kali.
  const [person, setPerson] = useState<Omit<Done, 'place'>>()
  const errors = { ...fieldErrors(add.error), ...missing }

  async function save(form: FormData, saved: () => void) {
    const text = (key: string) => String(form.get(key) ?? '').trim()
    const empty = {
      ...(!draft.unit && { unit_id: 'Pilih kamar atau rumahnya dulu.' }),
      ...(account && !person && !text('email') && { email: 'Isi emailnya, atau hapus centang Buatkan akun.' }),
    }
    setMissing(empty)
    if (!draft.unit || Object.keys(empty).length > 0) return
    try {
      let who = person
      if (!who) {
        const input = { name: text('name'), phone: text('phone'), email: account ? text('email') : '' }
        const { id, temporary_password } = await add.mutateAsync(input)
        who = { id, input, password: temporary_password }
        setPerson(who)
      }
      await start.mutateAsync(draft.toInput(form, who.id))
      saved()
      onDone({ ...who, place: `${draft.unit.name}, ${draft.unit.property_name}` })
      window.scrollTo(0, 0)
    } catch {
      // Pesannya sudah tampil di formulir lewat add.error dan start.error.
    }
  }

  return (
    <EditForm
      isNew
      action="Simpan penyewa"
      pending={add.isPending || start.isPending}
      error={start.error ?? add.error}
      extra={[draft.unit?.id, draft.date, draft.dueDay, draft.free, draft.billingStart]}
      onSave={(form, saved) => void save(form, saved)}
    >
      <Card>
        <h2 className="mb-6 text-xl font-semibold">1. Orangnya</h2>
        {person ? (
          <p className="rounded-control bg-sky-soft px-4 py-3 leading-relaxed">
            Data {person.input.name} sudah tersimpan. Perbaiki bagian sewanya, lalu tekan Simpan penyewa lagi.
          </p>
        ) : (
          <div className="grid gap-6">
            <TextField label="Nama" name="name" defaultValue={prefill?.name} maxLength={100} autoComplete="off" error={errors.name} />
            <TextField label="Nomor WhatsApp (boleh kosong)" name="phone" type="tel" defaultValue={prefill?.phone} autoComplete="off" hint="Dipakai untuk mengirim pengingat tagihan." error={errors.phone} />
            <CheckField label="Buatkan akun" checked={account} onChange={(e) => setAccount(e.target.checked)} hint="Penyewa bisa melihat tagihan, mengirim bukti transfer, dan melapor kerusakan sendiri." />
            {account && <TextField label="Email" name="email" type="email" autoComplete="off" hint="Dipakai penyewa untuk masuk." onChange={() => setMissing({})} error={errors.email} />}
          </div>
        )}
      </Card>
      <Card>
        <h2 className="mb-6 text-xl font-semibold">2. Sewanya</h2>
        <div className="grid gap-6">
          <LeaseFields draft={draft} units={units} settings={settings} errors={{ ...fieldErrors(start.error), ...(!draft.unit && missing) }} />
        </div>
      </Card>
    </EditForm>
  )
}

function Finished({ done, onAgain }: { done: Done; onAgain: () => void }) {
  const { id, input, password, place } = done
  return (
    <div className="max-w-3xl">
      <div className="rounded-card bg-white p-6 text-center md:p-10">
        <CircleCheck className="mx-auto size-14 text-sky-deep" aria-hidden="true" />
        <div className="mt-4 grid justify-items-center">
          <PageTitle title={`${input.name} sudah menempati ${place}`}>
            {password ? 'Tinggal kirim password awalnya di bawah ini.' : 'Tagihannya dibuat otomatis setiap bulan. Tidak ada lagi yang perlu diisi.'}
          </PageTitle>
        </div>
        {password && (
          <div className="mt-8 text-left">
            <NewPassword {...input} phone={input.phone.replace(/\D/g, '').replace(/^0/, '62')} password={password} />
          </div>
        )}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink to="/admin/unit">Kembali ke daftar kamar</ButtonLink>
          <button type="button" onClick={onAgain} className="min-h-11 rounded-control bg-surface px-5 text-sm font-semibold transition-colors hover:bg-line">
            Isi penyewa lain
          </button>
          <ButtonLink to={`/admin/penyewa/${id}`} variant="quiet">
            Buka data {input.name}
          </ButtonLink>
        </div>
      </div>
    </div>
  )
}
