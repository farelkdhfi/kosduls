import { useState } from 'react'
import type { UnitDetail } from '../lib/catalog'

export function Gallery({ photos }: { photos: UnitDetail['photos'] }) {
  const [index, setIndex] = useState(0)
  const current = photos[Math.min(index, photos.length - 1)]

  return (
    <div>
      <img src={current.url} alt={current.alt_text} className="aspect-[4/3] max-h-[34rem] w-full rounded-stage bg-surface object-contain" />
      {photos.length > 1 && (
        <ul className="mt-3 flex gap-3 overflow-x-auto p-1">
          {photos.map((photo, i) => (
            <li key={photo.url} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Tampilkan foto ${i + 1}`}
                aria-pressed={photo === current}
                className="block overflow-hidden rounded-control ring-ink aria-pressed:ring-2"
              >
                <img src={photo.url} alt="" loading="lazy" className="h-16 w-24 object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
