import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api } from '../lib/api'
import { createQueryClient } from '../lib/queryClient'
import { WakingNotice } from './WakingNotice'

function Page({ path }: { path: string }) {
  const { data, error } = useQuery({ queryKey: [path], queryFn: () => api<string>(path) })
  return <p>{data ?? error?.message ?? 'menunggu'}</p>
}
const open = (path: string) =>
  render(
    <QueryClientProvider client={createQueryClient()}>
      <Page path={path} />
      <WakingNotice />
    </QueryClientProvider>,
  )
const starting = () => Response.json({ error: { code: 'backend_starting', message: 'Sedang dinyalakan' } }, { status: 503 })
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('menunggu server menyala, lalu menampilkan datanya tanpa dimuat ulang', async () => {
  const ready = Date.now() + 60_000
  vi.stubGlobal('fetch', vi.fn(async () => (Date.now() < ready ? starting() : Response.json({ data: 'isi halaman' }))))
  open('/a')
  await wait(3000)
  expect(screen.queryByText(/Server sedang dinyalakan/)).toBeNull()
  await wait(2000)
  expect(screen.getByText(/Server sedang dinyalakan/)).toBeTruthy()
  await wait(60_000)
  expect(screen.getByText('isi halaman')).toBeTruthy()
  expect(screen.queryByText(/Server sedang dinyalakan/)).toBeNull()

  // Server baru saja menjawab, jadi permintaan lambat berikutnya bukan karena mati.
  cleanup()
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
  open('/b')
  await wait(10_000)
  expect(screen.queryByText(/Server sedang dinyalakan/)).toBeNull()
})

it('berhenti menunggu kalau server tidak kunjung menyala', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => starting()))
  open('/c')
  await wait(120_000)
  expect(screen.getByText('Sedang dinyalakan')).toBeTruthy()
})
