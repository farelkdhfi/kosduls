import { Link } from 'react-router'
import { AdminState, Card } from '../../components/AdminState'
import { ButtonLink } from '../../components/ButtonLink'
import { PageTitle } from '../../components/PageTitle'
import { useTenants } from '../../lib/tenancy'

export function TenantsPage() {
  const { data, error, refetch } = useTenants()
  if (!data) return <AdminState title="Penyewa" error={error} onRetry={() => void refetch()} />

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title="Penyewa" />
        <ButtonLink to="/admin/penyewa/baru">Tambah penyewa</ButtonLink>
      </div>
      <div className="mt-8">
        <Card>
          {data.length === 0 ? (
            <p className="text-muted">Belum ada penyewa. Tambahkan yang pertama, lalu pilih kamar atau rumah yang disewa.</p>
          ) : (
            <ul className="-my-4 divide-y divide-line">
              {data.map((t) => (
                <li key={t.id} className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-4">
                  <div className="min-w-0">
                    <Link to={`/admin/penyewa/${t.id}`} className="font-semibold after:absolute after:inset-0 after:rounded-control hover:text-sky-deep">
                      {t.name}
                    </Link>
                    <p className="truncate text-sm text-muted">{t.email || 'Tanpa akun'}</p>
                  </div>
                  <p className="text-sm">{!t.is_active ? 'Akun nonaktif' : t.living_in || <span className="text-muted">Tidak sedang menyewa</span>}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
