import { useSyncExternalStore } from 'react'

export type ToastAction = { label: string } & ({ to: string } | { href: string } | { onClick: () => void })
export type ToastInput = { text: string; action?: ToastAction }
export type Toast = ToastInput & { id: number }

// Hanya satu yang tampil. Pesan lama yang menumpuk membuat pemilik ragu mana yang baru.
let current: Toast | null = null
let lastId = 0
const listeners = new Set<() => void>()

function set(next: Toast | null) {
  current = next
  for (const notify of listeners) notify()
}

export const showToast = (input: string | ToastInput) => set({ ...(typeof input === 'string' ? { text: input } : input), id: ++lastId })
export const hideToast = () => set(null)

export const useToast = () =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    () => current,
  )
