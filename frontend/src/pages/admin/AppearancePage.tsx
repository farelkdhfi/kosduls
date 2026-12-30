import { useState } from 'react'
import { AdminState, Card } from '../../components/AdminState'
import { ConfirmButton } from '../../components/ConfirmButton'
import { CropDialog } from '../../components/CropDialog'
import { FilePick, UploadError } from '../../components/FilePick'
import { PageTitle } from '../../components/PageTitle'
import { SiteImage } from '../../components/SiteImage'
import { useRemove, useSendPhoto } from '../../lib/admin'
import { useSite, type SiteSlot } from '../../lib/catalog'
import { openImage } from '../../lib/image'

type Place = { slot: SiteSlot; title: string; text: string; ratio: number; frame: string }

// Rasionya sama dengan yang dijaga backend di site_images.go.
const places: Place[] = [
  { slot: 'utama', title: 'Gambar utama', text: 'Gambar besar di bagian atas beranda. Bentuknya tegak, rasio 4:5.', ratio: 4 / 5, frame: 'aspect-[4/5] max-w-56' },
  { slot: 'kos', title: 'Kartu kamar kos', text: 'Gambar di pilihan "Kamar kos". Bentuknya melebar, rasio 8:5.', ratio: 8 / 5, frame: 'aspect-[8/5] max-w-80' },
  { slot: 'kontrakan', title: 'Kartu rumah kontrakan', text: 'Gambar di pilihan "Rumah kontrakan". Bentuknya melebar, rasio 8:5.', ratio: 8 / 5, frame: 'aspect-[8/5] max-w-80' },
]

export function AppearancePage() {
  const { data, error, refetch } = useSite()
  if (!data) return <AdminState title="Tampilan beranda" error={error} onRetry={() => void refetch()} />

  return (
    <div className="max-w-3xl">
      <PageTitle title="Tampilan beranda">Ganti gambar di halaman depan website. Perubahannya langsung terlihat pengunjung.</PageTitle>
      <div className="mt-8 grid gap-6">
        {places.map((place) => (
          <Card key={place.slot}>
            <SiteImageForm place={place} custom={Boolean(data.images?.[place.slot])} />
          </Card>
        ))}
      </div>
    </div>
  )
}

function SiteImageForm({ place, custom }: { place: Place; custom: boolean }) {
  const { slot, title, text, ratio, frame } = place
  const path = `/admin/site-images/${slot}`
  const send = useSendPhoto()
  const reset = useRemove('Gambar kembali ke bawaan')
  const [image, setImage] = useState<ImageBitmap | null>(null)

  async function pick(file: File) {
    send.reset()
    const opened = await openImage(file)
    if (opened) setImage(opened)
    else send.mutate({ method: 'PUT', path, file })
  }

  function finish() {
    image?.close()
    setImage(null)
  }

  return (
    <section className="grid gap-6 sm:grid-cols-[minmax(0,20rem)_1fr] sm:items-center">
      <SiteImage slot={slot} className={`${frame} w-full rounded-control`} />
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 leading-relaxed text-muted">{text}</p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <FilePick
            disabled={send.isPending}
            onPick={([file]) => void pick(file)}
            className="flex min-h-11 items-center rounded-control bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-ink/85 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
          >
            Ganti gambar<span className="sr-only"> {title}</span>
          </FilePick>
          {custom && (
            <ConfirmButton
              label="Pakai bawaan"
              title="Kembali ke ilustrasi bawaan?"
              text="Gambar yang kamu unggah dihapus. Kamu bisa mengunggahnya lagi kapan saja."
              action="Pakai bawaan"
              pending={reset.isPending}
              error={reset.error}
              onConfirm={(close) => reset.mutate(path, { onSuccess: close })}
            />
          )}
        </div>
        {!image && <UploadError error={send.error} />}
      </div>
      {image && (
        <CropDialog image={image} ratio={ratio} title={title} pending={send.isPending} error={send.error} onCancel={finish} onSave={(file) => send.mutate({ method: 'PUT', path, file }, { onSuccess: finish })} />
      )}
    </section>
  )
}
