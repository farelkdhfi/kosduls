import { Menu, X } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router'
import { Logo } from '../components/Logo'
import type { NavItem } from '../lib/navigation'

/** Kerangka halaman setelah login. Dipakai pemilik dan penyewa dengan menu berbeda. */
export function AccountLayout({ nav, label }: { nav: NavItem[]; label: string }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-[17rem_1fr]">
      <aside className="lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:p-4">
        <div className="bg-white px-5 py-4 lg:flex lg:flex-1 lg:flex-col lg:overflow-y-auto lg:rounded-card lg:px-3 lg:py-6">
          <div className="flex items-center justify-between lg:px-3">
            <Logo to={nav[0].to} />
            <button
              type="button"
              className="-mr-2.5 grid size-11 place-items-center rounded-control lg:hidden"
              aria-expanded={open}
              aria-controls="menu-akun"
              aria-label={open ? 'Tutup menu' : 'Buka menu'}
              onClick={() => setOpen(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
          <nav id="menu-akun" aria-label={label} className={`${open ? 'grid' : 'hidden'} mt-4 gap-1 lg:mt-8 lg:grid`}>
            {nav.map(({ to, label, icon: Icon }, i) => (
              <NavLink
                key={to}
                to={to}
                end={i === 0}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-semibold transition-colors ${
                    isActive ? 'bg-ink text-white' : 'text-muted hover:bg-surface hover:text-ink'
                  }`
                }
              >
                <Icon className="size-5" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>
          <Link to="/" className={`${open ? 'block' : 'hidden'} mt-4 rounded px-3 py-2 text-sm font-medium text-muted hover:text-ink lg:mt-auto lg:block`}>
            Lihat website
          </Link>
        </div>
      </aside>
      <main className="px-5 py-8 md:px-10 lg:py-10">
        <Outlet />
      </main>
      <ScrollRestoration />
    </div>
  )
}
