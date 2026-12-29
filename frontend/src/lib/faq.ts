export type FaqItem = { question: string; answer: string }

// Draf. Minta pemilik memeriksa jawabannya sebelum website dirilis.
export const faqItems: FaqItem[] = [
  {
    question: 'Apakah saya bisa melihat kamarnya dulu?',
    answer: 'Bisa. Buka halaman kamar atau rumah yang kamu minati, lalu ajukan survei dengan tanggal yang kamu mau. Pemilik akan menghubungi nomor WhatsApp kamu.',
  },
  {
    question: 'Bagaimana cara membayar sewa?',
    answer: 'Bayar lewat transfer atau tunai langsung ke pemilik. Tidak ada pembayaran di dalam website. Untuk transfer, unggah bukti bayarnya di akun penyewa.',
  },
  {
    question: 'Bagaimana saya tahu pembayaran sudah diterima?',
    answer: 'Status di akun penyewa berubah menjadi diterima setelah pemilik memeriksanya, dan kwitansinya bisa kamu unduh. Kalau ditolak, alasannya ikut ditampilkan supaya kamu bisa mengunggah ulang.',
  },
  {
    question: 'Dari mana saya mendapat akun penyewa?',
    answer: 'Pemilik membuatkan akun saat kamu mulai menyewa. Pengunjung yang masih mencari tempat tidak perlu akun.',
  },
  {
    question: 'Ada yang rusak di kamar, lapor ke mana?',
    answer: 'Masuk ke akun penyewa, lalu kirim keluhan. Kamu bisa memantau apakah keluhannya baru diterima, sedang dikerjakan, atau sudah selesai.',
  },
]
