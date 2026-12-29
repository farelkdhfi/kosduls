/** `number` berformat 628xxxxxxxxxx. Selama pemilik belum mengisinya, hasilnya null. */
export function whatsAppLink(message: string, number: string | undefined) {
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : null
}
