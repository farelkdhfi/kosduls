import type { Occupancy } from '../lib/admin'
import { statusLabel } from '../lib/catalog'

const styles: Record<Occupancy, string> = {
  tersedia: 'bg-sky-soft text-sky-deep',
  terisi: 'bg-ink text-white',
  gratis: 'border border-line bg-white text-ink',
  perbaikan: 'bg-line text-ink',
}

export function StatusBadge({ status }: { status: Occupancy }) {
  return <span className={`inline-block rounded-lg px-2.5 py-1 text-sm font-semibold ${styles[status]}`}>{status === 'gratis' ? 'Gratis' : statusLabel[status]}</span>
}
