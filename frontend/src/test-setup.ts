import { configure } from '@testing-library/react'

// Halaman diunduh saat dibuka, jadi beri waktu lebih di komputer yang sibuk.
configure({ asyncUtilTimeout: 4000 })
