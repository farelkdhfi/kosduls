import { ImagePlus } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { useRemove, useSetCover, useUploadPhoto, type Photo } from '../lib/admin'
import { fieldErrors } from '../lib/api'
import { shrinkImage } from '../lib/image'

const most = 10

/** `path` adalah alamat unggah, misalnya `/admin/units/3/photos`. */
export function PhotoManager({ photos, path, hint }: { photos: Photo[]; path: string; hint: string }) {
  const upload = useUploadPhoto(path)
  const remove = useRemove()
  const setCover = useSetCover()
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [problems, setProblems] = useState<string[]>([])
  const room = most - photos.length
  const actionError = remove.error ?? setCover.error

  async function add(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget
    const picked = [...(input.files ?? [])]
    const files = picked.slice(0, room)
    const failed = picked.length > files.length ? [`Hanya ${files.length} foto pertama yang diunggah, karena batasnya ${most} foto.`] : []
    // Satu per satu, supaya urutannya sama dengan yang dipilih dan sinyal lemah tidak kewalahan.
    for (const [i, file] of files.entries()) {
      setProgress({ done: i, total: files.length })
      try {
        await upload.mutateAsync(await shrinkImage(file))
      } catch (error) {
        const reason = fieldErrors(error as Error).photo ?? (error as Error).message
        failed.push(`${file.name}: ${reason}`)
      }
    }
    setProgress(null)
    setProblems(failed)
    input.value = '' // Supaya file yang sama bisa dipilih lagi.
  }

  return (
    <section>
      <h2 className="text-xl font-semibold">Foto</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">{hint}</p>
      <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {photos.map((photo, i) => (
          <li key={photo.id}>
            <img src={photo.url} alt={`Foto ${i + 1}`} loading="lazy" className="aspect-[4/3] w-full rounded-control bg-surface object-cover" />
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 text-sm">
              {i === 0 ? (
                <span className="py-2 font-semibold">Foto sampul</span>
              ) : (
                <button type="button" disabled={setCover.isPending} onClick={() => setCover.mutate(photo.id)} className="rounded py-2 font-medium text-muted hover:text-ink">
                  Jadikan sampul
                </button>
              )}
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate(`/admin/photos/${photo.id}`)}
                aria-label={`Hapus foto ${i + 1}`}
                className="rounded py-2 font-medium text-danger"
              >
                Hapus
              </button>
            </div>
          </li>
        ))}
        {room > 0 && (
          <li>
            <label className="flex aspect-[4/3] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-control border-2 border-dashed border-line text-center text-sm font-semibold text-muted transition-colors hover:border-ink hover:text-ink has-focus-visible:border-ink has-disabled:cursor-wait has-disabled:opacity-60">
              <ImagePlus className="size-6" aria-hidden="true" />
              {progress ? `Mengunggah ${progress.done + 1} dari ${progress.total}` : 'Tambah foto'}
              <input type="file" accept="image/*" multiple disabled={progress !== null} onChange={(e) => void add(e)} className="sr-only" />
            </label>
          </li>
        )}
      </ul>
      {(problems.length > 0 || actionError) && (
        <ul role="alert" className="mt-4 grid gap-1 rounded-control bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
          {actionError && <li>{actionError.message}</li>}
        </ul>
      )}
    </section>
  )
}
