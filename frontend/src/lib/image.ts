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
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return file // Browser tidak mengenali formatnya. Biarkan server yang menjelaskan.
  }
  const { width, height } = fitInside(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return file
  context.fillStyle = '#fff'
  context.fillRect(0, 0, width, height)
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.85))
}
