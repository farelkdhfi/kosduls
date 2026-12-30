import { ImagePlus } from 'lucide-react'
import { useState } from 'react'
import { useRemove, useSendPhoto, useSetCover, type Photo } from '../lib/admin'
import { fieldErrors } from '../lib/api'
import { centered, cropImage, openImage, photoRatio } from '../lib/image'
import { CropDialog } from './CropDialog'
import { FilePick } from './FilePick'

const most = 10
const action = 'rounded py-2 font-medium'

type Target = { method: 'POST' | 'PUT'; path: string }
type Editing = Target & { image: ImageBitmap }

/** `path` adalah alamat unggah, misalnya `/admin/units/3/photos`. */
export function PhotoManager({ photos, path, hint }: { photos: Photo[]; path: string; hint: string }) {
  const send = useSendPhoto()
  const remove = useRemove('Foto sudah dihapus')
  const setCover = useSetCover()
  const [editing, setEditing] = useState<Editing | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [problems, setProblems] = useState<string[]>([])
  const room = most - photos.length
  const busy = progress !== null
  const actionError = remove.error ?? setCover.error

  /** Satu foto dipotong sendiri oleh pemilik. */
  async function edit(file: File, target: Target) {
    setProblems([])
    send.reset()
    const image = await openImage(file)
    if (image) setEditing({ ...target, image })
    else await sendAll([file], target)
  }

  /** Banyak foto sekaligus dipotong otomatis di tengah, lalu diunggah satu per satu supaya urutannya tetap. */
  async function sendAll(picked: File[], target: Target) {
    const files = target.method === 'POST' ? picked.slice(0, room) : picked
    const failed = picked.length > files.length ? [`Hanya ${files.length} foto pertama yang diunggah, karena batasnya ${most} foto.`] : []
    for (const [i, file] of files.entries()) {
      setProgress({ done: i, total: files.length })
      try {
        const image = await openImage(file)
        const cropped = image && (await cropImage(image, photoRatio, centered))
        image?.close()
        await send.mutateAsync({ ...target, file: cropped ?? file })
      } catch (error) {
        failed.push(`${file.name}: ${fieldErrors(error as Error).photo ?? (error as Error).message}`)
      }
    }
    setProgress(null)
    setProblems(failed)
  }

  function finish() {
    editing?.image.close()
    setEditing(null)
  }

  const add: Target = { method: 'POST', path }

  return (
    <section>
      <h2 className="text-xl font-semibold">Foto</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">{hint} Semua foto dipotong ke rasio 4:3. Kalau memilih beberapa sekaligus, potongannya otomatis di tengah.</p>
      <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {photos.map((photo, i) => (
          <li key={photo.id}>
            <img src={photo.url} alt={`Foto ${i + 1}`} loading="lazy" className="aspect-[4/3] w-full rounded-control bg-surface object-cover" />
            <div className="mt-1 text-sm">
              {i === 0 ? (
                <span className="block py-2 font-semibold">Foto sampul</span>
              ) : (
                <button type="button" disabled={setCover.isPending} onClick={() => setCover.mutate(photo.id)} className={`${action} text-muted hover:text-ink`}>
                  Jadikan sampul
                </button>
              )}
              <div className="flex gap-x-5">
                <FilePick disabled={busy} onPick={([file]) => void edit(file, { method: 'PUT', path: `/admin/photos/${photo.id}` })} className={`${action} has-focus-visible:outline-2`}>
                  Ganti<span className="sr-only"> foto {i + 1}</span>
                </FilePick>
                <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(`/admin/photos/${photo.id}`)} aria-label={`Hapus foto ${i + 1}`} className={`${action} text-danger`}>
                  Hapus
                </button>
              </div>
            </div>
          </li>
        ))}
        {room > 0 && (
          <li>
            <FilePick
              multiple
              disabled={busy}
              onPick={(files) => void (files.length === 1 ? edit(files[0], add) : sendAll(files, add))}
              className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-control border-2 border-dashed border-line text-center text-sm font-semibold text-muted transition-colors hover:border-ink hover:text-ink has-focus-visible:border-ink"
            >
              <ImagePlus className="size-6" aria-hidden="true" />
              {progress ? `Mengunggah ${progress.done + 1} dari ${progress.total}` : 'Tambah foto'}
            </FilePick>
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
      {editing && (
        <CropDialog
          image={editing.image}
          ratio={photoRatio}
          title={editing.method === 'PUT' ? 'Ganti foto' : 'Tambah foto'}
          pending={send.isPending}
          error={send.error}
          onCancel={finish}
          onSave={(file) => send.mutate({ method: editing.method, path: editing.path, file }, { onSuccess: finish })}
        />
      )}
    </section>
  )
}
