import { Menu, X } from 'lucide-react'
import { useState } from 'react'
import { Link, Outlet, ScrollRestoration } from 'react-router'
import { ButtonLink } from '../components/ButtonLink'
import { Logo } from '../components/Logo'
import { publicNav } from '../lib/navigation'

export function PublicLayout() {
  const [open, setOpen] = useState(false)

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#isi" className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:m-3 focus:rounded-control focus:bg-white focus:p-3">
        Langsung ke isi
      </a>
      <header className="relative z-10 bg-white">
        <div className="shell grid h-20 grid-cols-[1fr_auto] items-center md:grid-cols-[1fr_auto_1fr]">
          <nav aria-label="Utama" className="hidden gap-7 text-sm font-medium md:flex">
            {publicNav.map((item) => (
              <Link key={item.to} to={item.to} className="rounded py-2 text-muted transition-colors hover:text-ink">
                {item.label}
              </Link>
            ))}
          </nav>
          <Logo />
          <div className="hidden justify-self-end md:block">
            <ButtonLink to="/masuk">Masuk</ButtonLink>
          </div>
          <button
            type="button"
            className="-mr-2.5 grid size-11 place-items-center rounded-control md:hidden"
            aria-expanded={open}
            aria-controls="menu-hp"
            aria-label={open ? 'Tutup menu' : 'Buka menu'}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
        {open && (
          <nav id="menu-hp" aria-label="Utama" className="shell absolute inset-x-0 grid gap-1 border-b border-line bg-white pb-6 md:hidden">
            {[...publicNav, { to: '/masuk', label: 'Masuk' }].map((item) => (
              <Link key={item.to} to={item.to} onClick={() => setOpen(false)} className="rounded py-3 text-lg font-medium">
                {item.label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      <main id="isi" className="flex-1">
        <Outlet />
      </main>

      <footer className="shell mt-24 pb-10">
        <div className="flex flex-col gap-6 border-t border-line pt-8 md:flex-row md:items-center md:justify-between">
          <div>
            <Logo />
            <p className="mt-3 text-sm text-muted">Kos dan kontrakan, langsung dari pemiliknya.</p>
          </div>
          <nav aria-label="Kaki halaman" className="flex flex-wrap gap-x-7 gap-y-2 text-sm font-medium">
            {publicNav.map((item) => (
              <Link key={item.to} to={item.to} className="rounded py-1 text-muted transition-colors hover:text-ink">
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
      <ScrollRestoration />
    </div>
  )
}
