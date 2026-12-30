import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { centered, cropArea, cropImage, drawArea, type Crop } from '../lib/image'
import { UploadError } from './FilePick'

const arrows: Record<string, [number, number]> = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
const previewWidth = 960
const blurryBelow = 700

type Props = {
  image: ImageBitmap
  /** Lebar dibagi tinggi. */
  ratio: number
  title: string
  pending: boolean
  error: Error | null
  onCancel: () => void
  onSave: (file: Blob) => void
}

/** Memilih bagian gambar yang dipakai. Rasionya terkunci supaya tata letak website tidak berubah. */
export function CropDialog({ image, ratio, title, pending, error, onCancel, onSave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const id = useId()
  const [crop, setCrop] = useState(centered)
  const area = cropArea(image, ratio, crop)

  useEffect(() => dialog.current?.showModal(), [])
  useEffect(() => {
    if (canvas.current) drawArea(canvas.current, image, cropArea(image, ratio, crop))
  }, [image, ratio, crop])

  /** Jarak geser dihitung dari lebar bingkai: 1 berarti sejauh satu bingkai penuh. */
  function move(dx: number, dy: number) {
    setCrop((now) => {
      const { left, top, width, height } = cropArea(image, ratio, now)
      return keepInside({ ...now, x: (left + width / 2 - dx * width) / image.width, y: (top + height / 2 - dy * width) / image.height })
    })
  }

  // Disimpan setelah dibatasi, supaya menggeser balik dari tepi langsung terasa.
  function keepInside(next: Crop): Crop {
    const { left, top, width, height } = cropArea(image, ratio, next)
    return { zoom: next.zoom, x: (left + width / 2) / image.width, y: (top + height / 2) / image.height }
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!drag.current) return
    const frame = e.currentTarget.getBoundingClientRect().width
    move((e.clientX - drag.current.x) / frame, (e.clientY - drag.current.y) / frame)
    drag.current = { x: e.clientX, y: e.clientY }
  }

  function onKeyDown(e: KeyboardEvent) {
    const step = arrows[e.key]
    if (!step) return
    e.preventDefault()
    move(step[0] * 0.05, step[1] * 0.05)
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        if (!pending) onCancel()
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-card bg-white p-6 text-ink backdrop:bg-ink/50 md:p-8"
    >
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">Geser gambarnya sampai pas. Yang terlihat di bingkai ini yang tampil di website.</p>
      <canvas
        ref={canvas}
        width={previewWidth}
        height={Math.round(previewWidth / ratio)}
        role="application"
        aria-label="Geser gambar dengan tombol panah"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerMove={onPointerMove}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        style={{ aspectRatio: ratio, maxWidth: `calc(50dvh * ${ratio})` }}
        className="mx-auto mt-5 w-full cursor-grab touch-none rounded-control bg-surface active:cursor-grabbing"
      />
      <label className="mt-5 grid gap-2 text-sm font-semibold">
        Perbesar
        <input type="range" min={1} max={3} step={0.01} value={crop.zoom} onChange={(e) => setCrop(keepInside({ ...crop, zoom: Number(e.target.value) }))} className="h-6 w-full cursor-pointer accent-ink" />
      </label>
      {area.width < blurryBelow && <p className="mt-3 rounded-control bg-surface px-4 py-3 text-sm leading-relaxed">Bagian yang dipilih kecil, jadi bisa terlihat buram di layar besar.</p>}
      <UploadError error={error} />
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" disabled={pending} onClick={onCancel} className="min-h-11 rounded-control bg-surface px-5 text-sm font-semibold disabled:opacity-60">
          Batal
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => void cropImage(image, ratio, crop).then((file) => file && onSave(file))}
          className="min-h-11 rounded-control bg-ink px-5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? 'Mengunggah...' : 'Pakai gambar ini'}
        </button>
      </div>
    </dialog>
  )
}
