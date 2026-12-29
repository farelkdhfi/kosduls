import { PageTitle } from '../components/PageTitle'

/** Penanda halaman yang belum dibuat. Hapus file ini setelah tahap 8 selesai. */
export function UpcomingPage({ title, stage, inShell = false }: { title: string; stage: number; inShell?: boolean }) {
  return (
    <div className={inShell ? 'shell pt-10' : ''}>
      <PageTitle title={title} />
      <p className={`mt-8 rounded-card p-8 text-muted md:p-12 ${inShell ? 'bg-surface' : 'bg-white'}`}>
        Halaman ini dikerjakan di tahap {stage}.
      </p>
    </div>
  )
}
