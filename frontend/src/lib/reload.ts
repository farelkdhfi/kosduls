const KEY = 'kosduls-muat-ulang'

/**
 * Setelah website diperbarui, halaman yang masih terbuka mencari file versi lama
 * yang sudah tidak ada. Muat ulang sekali untuk mengambil versi baru. Jeda satu
 * menit mencegah halaman memuat ulang terus-menerus kalau penyebabnya lain.
 */
export function reloadAfterDeploy() {
  if (!navigator.onLine) return
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY)) < 60_000) return
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    return
  }
  location.reload()
}
