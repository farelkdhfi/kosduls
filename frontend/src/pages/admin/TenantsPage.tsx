import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { AdminState, Card, Empty } from '../../components/AdminState'
import { ButtonLink } from '../../components/ButtonLink'
import { ChoiceGroup } from '../../components/ChoiceGroup'
import { PageTitle } from '../../components/PageTitle'
import { SearchBox } from '../../components/SearchBox'
import { useTenants, type TenantSummary } from '../../lib/tenancy'

export function TenantsPage() {
  const { data, error, refetch } = useTenants()
  const [q, setQ] = useState('')
  const [group, setGroup] = useState('menyewa')
  if (!data) return <AdminState title="Penyewa" error={error} onRetry={() => void refetch()} />

  const living = data.filter((t) => t.living_in)
  const groups = [
    { value: 'menyewa', label: `Sedang menyewa (${living.length})` },
    { value: 'keluar', label: `Tidak menyewa (${data.length - living.length})` },
  ]
  // Pencarian selalu mencakup semua orang, supaya yang sudah keluar tetap ketemu.
  const matches = (t: TenantSummary) => [t.name, t.living_in, t.email, t.phone].join(' ').toLowerCase().includes(q.toLowerCase())
  const shown = q ? data.filter(matches) : group === 'menyewa' ? living : data.filter((t) => !t.living_in)

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title="Penyewa" />
        <ButtonLink to="/admin/penyewa/baru">Isi penyewa baru</ButtonLink>
      </div>
      {data.length === 0 ? (
        <div className="mt-8">
          <Empty title="Belum ada penyewa" action={<ButtonLink to="/admin/penyewa/baru">Isi penyewa baru</ButtonLink>}>
            Isi namanya dan kamar yang ditempati. Tagihannya nanti dibuat otomatis.
          </Empty>
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-4">
            <SearchBox label="Cari nama, kamar, atau nomor" value={q} onSearch={setQ} />
            {!q && living.length < data.length && <ChoiceGroup legend="Kelompok" hideLegend name="kelompok" value={group} options={groups} onChange={setGroup} />}
          </div>
          <div className="mt-6">
            {shown.length === 0 ? (
              <Empty title={q ? `Tidak ada yang cocok dengan "${q}"` : 'Tidak ada yang sedang menyewa'} />
            ) : (
              <Card>
                <ul className="-my-4 divide-y divide-line">
                  {shown.map((t) => (
                    <li key={t.id} className="relative flex items-center gap-4 py-4">
                      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sky-soft font-bold text-sky-deep" aria-hidden="true">
                        {t.name[0].toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <Link to={`/admin/penyewa/${t.id}`} className="font-semibold after:absolute after:inset-0 after:rounded-control hover:text-sky-deep">
                          {t.name}
                        </Link>
                        <p className="text-sm text-muted">
                          {t.living_in || 'Tidak sedang menyewa'}
                          {!t.is_active && ', akun nonaktif'}
                        </p>
                      </div>
                      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  )
}
