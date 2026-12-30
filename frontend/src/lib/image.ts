const longestSide = 2000

/** Ukuran baru yang muat di batas, tanpa mengubah perbandingan dan tanpa memperbesar. */
export function fitInside(width: number, height: number, limit = longestSide) {
  const scale = Math.min(1, limit / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/**
 * Mengecilkan foto di browser sebelum diunggah. Foto HP 5 MB menjadi beberapa ratus
 * KB, jadi unggahan cepat walau sinyal lemah. Lokasi GPS di dalam foto ikut hilang,
 * karena gambarnya digambar ulang.
 */
export async function shrinkImage(file: File): Promise<Blob> {
  const image = await openImage(file)
  if (!image) return file
  const blob = await redraw(image, { left: 0, top: 0, width: image.width, height: image.height }, fitInside(image.width, image.height))
  image.close()
  return blob ?? file
}

/** Kosong kalau browser tidak mengenali formatnya. Dalam hal itu, biarkan server yang menjelaskan. */
export async function openImage(file: File): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return null
  }
}

/** Rasio semua foto properti dan unit. */
export const photoRatio = 4 / 3

export type Area = { left: number; top: number; width: number; height: number }
/** Titik tengah potongan memakai skala 0 sampai 1. `zoom` 1 berarti sebesar mungkin. */
export type Crop = { x: number; y: number; zoom: number }
export const centered: Crop = { x: 0.5, y: 0.5, zoom: 1 }

/** Bagian gambar yang dipakai. Rasionya selalu tepat dan tidak pernah keluar dari tepi gambar. */
export function cropArea(size: { width: number; height: number }, ratio: number, crop: Crop): Area {
  const width = Math.min(size.width, size.height * ratio) / crop.zoom
  const height = width / ratio
  return {
    left: clamp(crop.x * size.width - width / 2, size.width - width),
    top: clamp(crop.y * size.height - height / 2, size.height - height),
    width,
    height,
  }
}

const clamp = (value: number, most: number) => Math.max(0, Math.min(value, most))

/** Memotong gambar tanpa pernah memperbesarnya. */
export function cropImage(image: ImageBitmap, ratio: number, crop: Crop): Promise<Blob | null> {
  const area = cropArea(image, ratio, crop)
  return redraw(image, area, fitInside(area.width, area.height, 1600))
}

function redraw(image: ImageBitmap, area: Area, size: { width: number; height: number }): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  drawArea(canvas, image, area)
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
}

export function drawArea(canvas: HTMLCanvasElement, image: ImageBitmap, area: Area) {
  const context = canvas.getContext('2d')
  if (!context) return
  context.fillStyle = '#fff' // Bagian transparan menjadi putih, bukan hitam.
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, area.left, area.top, area.width, area.height, 0, 0, canvas.width, canvas.height)
}
