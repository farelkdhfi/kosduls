import { Plus } from 'lucide-react'
import type { FaqItem } from '../lib/faq'

export function Faq({ items }: { items: FaqItem[] }) {
  return (
    <div className="divide-y divide-line border-y border-line">
      {items.map((item) => (
        <details key={item.question} className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 font-semibold [&::-webkit-details-marker]:hidden">
            {item.question}
            <Plus className="size-5 shrink-0 transition-transform group-open:rotate-45" aria-hidden="true" />
          </summary>
          <p className="max-w-[65ch] pb-6 leading-relaxed text-muted">{item.answer}</p>
        </details>
      ))}
    </div>
  )
}
