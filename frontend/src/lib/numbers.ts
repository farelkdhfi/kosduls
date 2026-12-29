/** Membaca kolom angka seperti "1.250.000". Kosong menjadi null. */
export function readNumber(value: FormDataEntryValue | null): number | null {
  const digits = String(value ?? '').replace(/\D/g, '')
  return digits ? Number(digits) : null
}
