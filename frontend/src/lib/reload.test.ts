import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { reloadAfterDeploy } from './reload'

const reload = vi.fn()
beforeEach(() => {
  sessionStorage.clear()
  reload.mockClear()
  vi.stubGlobal('location', { reload })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('memuat ulang sekali saja, supaya halaman tidak berputar terus', () => {
  reloadAfterDeploy()
  reloadAfterDeploy()
  expect(reload).toHaveBeenCalledTimes(1)
})

it('tidak memuat ulang saat internet putus', () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  reloadAfterDeploy()
  expect(reload).not.toHaveBeenCalled()
})
