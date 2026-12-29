import { statusLabel, type UnitStatus } from '../lib/catalog'

const styles: Record<UnitStatus, string> = {
  tersedia: 'bg-sky-soft text-sky-deep',
  terisi: 'bg-ink text-white',
  perbaikan: 'bg-line text-ink',
}

export function StatusBadge({ status }: { status: UnitStatus }) {
  return <span className={`inline-block rounded-lg px-2.5 py-1 text-sm font-semibold ${styles[status]}`}>{statusLabel[status]}</span>
}
