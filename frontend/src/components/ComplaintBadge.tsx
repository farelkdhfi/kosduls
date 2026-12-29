import { complaintStatusLabel, type ComplaintStatus } from '../lib/complaints'

const styles: Record<ComplaintStatus, string> = { baru: 'bg-danger-soft text-danger', dikerjakan: 'bg-sky-soft text-sky-deep', selesai: 'bg-ink text-white' }

export function ComplaintBadge({ status }: { status: ComplaintStatus }) {
  return <span className={`inline-block rounded-lg px-2.5 py-1 text-sm font-semibold ${styles[status]}`}>{complaintStatusLabel[status]}</span>
}
