import { ExternalLink, LogOut, Menu } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { CountBadge } from '../components/CountBadge'
import { Dialog } from '../components/Dialog'
import { TopProgress } from '../components/Loading'
import { Logo } from '../components/Logo'
import { Toaster } from '../components/Toaster'
import { accountOf, useLogout, useMe } from '../lib/auth'
import { activeItem, countOf, type NavItem } from '../lib/navigation'
import { useSummary, type Summary } from '../lib/reports'

const onPhoneBar = 4

/** Kerangka halaman setelah login. Dipakai pemilik dan penyewa dengan menu berbeda. */
export function AccountLayout({ nav, label }: { nav: NavItem[]; label: string }) {
  const { pathname } = useLocation()
  const { data: user } = useMe()
  const { data: summary } = useSummary(user?.role === 'owner')
  const active = activeItem(nav, pathname)

  return (
    <div className="min-h-dvh bg-surface print:block print:bg-white lg:grid lg:grid-cols-[17rem_1fr]">
      <TopProgress />
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:p-4 print:hidden">
        <div className="flex flex-1 flex-col overflow-y-auto rounded-card bg-white px-3 py-6">
          <div className="px-3">
            <Logo to={nav[0].to} />
          </div>
          <nav aria-label={label} className="my-8 grid gap-1">
            {nav.map((item) => (
              <MenuLink key={item.to} item={item} active={item === active} summary={summary} />
            ))}
          </nav>
          <div className="mt-auto border-t border-line pt-4">
            <AccountLinks />
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="bg-white px-5 py-3 lg:hidden print:hidden">
          <Logo to={nav[0].to} />
        </header>
        <main className="px-5 pt-6 pb-32 md:px-10 lg:py-10 print:p-0">
          {active?.tabs && <SectionTabs item={active} summary={summary} />}
          <Outlet />
        </main>
      </div>
      <PhoneBar nav={nav} label={label} active={active} summary={summary} />
      <Toaster />
      <ScrollRestoration />
    </div>
  )
}

type LinkProps = { item: NavItem; active: boolean; summary?: Summary; onClick?: () => void }

function MenuLink({ item, active, summary, onClick }: LinkProps) {
  const { to, label, icon: Icon } = item
  return (
    <Link
      to={to}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-12 items-center gap-3 rounded-control px-3 font-semibold transition-colors ${active ? 'bg-ink text-white' : 'text-muted hover:bg-surface hover:text-ink'}`}
    >
      <Icon className="size-5" aria-hidden="true" />
      {label}
      <CountBadge count={countOf(item, summary)} className="ml-auto" />
    </Link>
  )
}

function AccountLinks() {
  const { data: user } = useMe()
  const logout = useLogout()
  const link = 'flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-sm font-medium text-muted transition-colors hover:bg-surface hover:text-ink'
  return (
    <div className="grid gap-1">
      {user && (
        <Link to={accountOf(user.role)} className="block rounded-control px-3 py-2 text-sm transition-colors hover:bg-surface">
          <span className="block truncate font-semibold">{user.name}</span>
          <span className="block truncate text-muted">{user.email}</span>
        </Link>
      )}
      <Link to="/" className={link}>
        <ExternalLink className="size-4" aria-hidden="true" />
        Lihat website
      </Link>
      <button type="button" disabled={logout.isPending} onClick={() => logout.mutate()} className={link}>
        <LogOut className="size-4" aria-hidden="true" />
        {logout.isPending ? 'Keluar...' : 'Keluar'}
      </button>
      {logout.isError && (
        <p role="alert" className="px-3 text-sm text-danger">
          Belum berhasil keluar. {logout.error.message}
        </p>
      )}
    </div>
  )
}

function SectionTabs({ item, summary }: { item: NavItem; summary?: Summary }) {
  return (
    <nav aria-label={`Bagian ${item.label}`} className="mb-8 flex gap-6 overflow-x-auto border-b border-line print:hidden">
      {item.tabs!.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          className="-mb-px flex min-h-12 shrink-0 items-center gap-2 border-b-3 border-transparent font-semibold text-muted -outline-offset-3 transition-colors hover:text-ink aria-[current=page]:border-ink aria-[current=page]:text-ink"
        >
          {tab.label}
          <CountBadge count={(summary && tab.count?.(summary)) ?? 0} />
        </NavLink>
      ))}
    </nav>
  )
}

/** Menu utama di bawah layar HP, dalam jangkauan jempol. */
function PhoneBar({ nav, label, active, summary }: { nav: NavItem[]; label: string; active?: NavItem; summary?: Summary }) {
  const [open, setOpen] = useState(false)
  const main = nav.slice(0, onPhoneBar)
  const rest = nav.slice(onPhoneBar)
  const cell = 'relative flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 text-xs font-semibold -outline-offset-3'
  const inRest = active !== undefined && rest.includes(active)
  const waiting = rest.reduce((total, item) => total + countOf(item, summary), 0)

  return (
    <>
      <nav aria-label={`${label}, bawah`} className="fixed inset-x-0 bottom-0 z-30 grid auto-cols-fr grid-flow-col border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden">
        {main.map((item) => (
          <Link key={item.to} to={item.to} aria-current={item === active ? 'page' : undefined} className={`${cell} ${item === active ? 'text-ink' : 'text-muted'}`}>
            <PhoneIcon icon={item.icon} active={item === active} count={countOf(item, summary)} />
            {item.short ?? item.label}
          </Link>
        ))}
        <button type="button" aria-expanded={open} onClick={() => setOpen(true)} className={`${cell} ${inRest ? 'text-ink' : 'text-muted'}`}>
          <PhoneIcon icon={Menu} active={inRest} count={waiting} />
          Menu
        </button>
      </nav>
      {open && (
        <Dialog title="Menu" onClose={() => setOpen(false)}>
          {/* Memilih apa pun di sini menutup menunya. */}
          <div onClick={(e) => (e.target as HTMLElement).closest('a') && setOpen(false)}>
            <nav aria-label={`${label} lainnya`} className="grid gap-1">
              {rest.map((item) => (
                <MenuLink key={item.to} item={item} active={item === active} summary={summary} />
              ))}
            </nav>
            <div className={rest.length > 0 ? 'mt-4 border-t border-line pt-4' : ''}>
              <AccountLinks />
            </div>
          </div>
        </Dialog>
      )}
    </>
  )
}

function PhoneIcon({ icon: Icon, active, count }: { icon: NavItem['icon']; active: boolean; count: number }) {
  return (
    <span className={`relative grid h-7 w-14 place-items-center rounded-full transition-colors ${active ? 'bg-ink text-white' : ''}`}>
      <Icon className="size-5" aria-hidden="true" />
      <CountBadge count={count} className="absolute -top-1.5 right-0 h-5 min-w-5 px-1" />
    </span>
  )
}
