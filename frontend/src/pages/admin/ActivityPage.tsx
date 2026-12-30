import { useSearchParams } from 'react-router'
import { AdminState, Card, Empty, Refreshing } from '../../components/AdminState'
import { PageTitle } from '../../components/PageTitle'
import { Pagination } from '../../components/Pagination'
import { formatMoment } from '../../lib/dates'
import { describeActivity, useActivity } from '../../lib/reports'

export function ActivityPage() {
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Number.parseInt(params.get('hal') ?? '1') || 1)
  const { data, error, isPlaceholderData, refetch } = useActivity(page)
  if (!data) return <AdminState title="Riwayat aktivitas" error={error} onRetry={() => void refetch()} />

  return (
    <div className="max-w-4xl">
      <PageTitle title="Riwayat aktivitas">Siapa mengubah apa, dan kapan.</PageTitle>
      <Refreshing when={isPlaceholderData}>
        <div className="mt-8">
          {data.data.length === 0 ? (
            <Empty title="Belum ada aktivitas" />
          ) : (
            <Card>
              <ul className="-my-3 divide-y divide-line">
                {data.data.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3">
                    <p className="min-w-0 flex-1 basis-64 leading-relaxed">
                      <span className="font-semibold">{a.actor_name || 'Sistem'}</span> {describeActivity(a)}
                    </p>
                    <time dateTime={a.created_at} className="text-sm text-muted">
                      {formatMoment(a.created_at)}
                    </time>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
        <Pagination page={page} pages={Math.ceil(data.meta.total / data.meta.per_page)} onChange={(hal) => setParams({ hal: String(hal) })} />
      </Refreshing>
    </div>
  )
}
