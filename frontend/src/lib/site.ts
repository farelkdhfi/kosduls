/** Nomor WhatsApp pemilik, format 628xxxxxxxxxx. Selama kosong, tombolnya tidak tampil. */
export const ownerWhatsApp = ''

export function whatsAppLink(message: string, number = ownerWhatsApp) {
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : null
}
