// Ilustrasi sementara sampai foto asli properti tersedia di tahap 4.
type Props = { className?: string; title?: string }

const a11y = (title?: string) => (title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true as const })

function Door({ x, y, open = false }: { x: number; y: number; open?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="46" height="92" fill={open ? '#f6d9a4' : '#16181d'} />
      {open ? <path d="M0 0l17 9v83H0z" fill="#2c313a" /> : <circle cx="38" cy="50" r="2.5" fill="#b9dcf6" />}
      <rect x="60" y="14" width="40" height="42" fill={open ? '#f6d9a4' : '#8fb9d8'} />
      <path d="M80 14v42" stroke="#fff" strokeWidth="3" />
    </g>
  )
}

export function KosIllustration({ className, title }: Props) {
  return (
    <svg viewBox="0 0 600 640" preserveAspectRatio="xMidYMax slice" className={className} {...a11y(title)}>
      <rect width="600" height="640" fill="#8ec5ee" />
      {/* Pohon di belakang */}
      <path d="M548 520V330" stroke="#5a4636" strokeWidth="12" />
      <circle cx="548" cy="290" r="66" fill="#3f6b4c" />
      <circle cx="590" cy="338" r="52" fill="#355c41" />
      {/* Menara tangga */}
      <path d="M56 176h112v384H56z" fill="#fff" />
      <path d="M140 176h28v384h-28z" fill="#d5e2ec" />
      <path d="M84 214h24v70H84zM84 318h24v70H84z" fill="#6f9dbf" />
      {/* Bangunan kamar */}
      <path d="M168 228h344v332H168z" fill="#f3f6f8" />
      <path d="M156 212h372v22H156z" fill="#fff" />
      <path d="M168 234h344v18H168z" fill="#c9d8e3" />
      <Door x={190} y={284} />
      <Door x={298} y={284} open />
      <Door x={406} y={284} />
      <path d="M156 376h372v20H156z" fill="#fff" />
      <path d="M168 396h344v18H168z" fill="#c9d8e3" />
      <Door x={190} y={468} />
      <Door x={298} y={468} />
      <Door x={406} y={468} />
      {/* Pagar balkon */}
      <path d="M168 336h344" stroke="#16181d" strokeWidth="5" />
      <path d="M184 336v40M208 336v40M232 336v40M256 336v40M280 336v40M304 336v40M328 336v40M352 336v40M376 336v40M400 336v40M424 336v40M448 336v40M472 336v40M496 336v40" stroke="#16181d" strokeWidth="2.5" />
      {/* Halaman */}
      <path d="M0 560h600v80H0z" fill="#dfe5e8" />
      <path d="M0 560h600v10H0z" fill="#c3ced5" />
      <path d="M0 560c6-40 22-58 40-58s32 20 38 58z" fill="#3f6b4c" />
      {/* Motor */}
      <g transform="translate(424 534)" fill="none" stroke="#16181d" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="20" cy="40" r="15" />
        <circle cx="98" cy="40" r="15" />
        <path d="M98 40L84 0h-10" />
        <path d="M20 40l12-22h34l12 16h12" strokeWidth="9" />
        <path d="M22 13h34" strokeWidth="9" />
      </g>
    </svg>
  )
}

export function KontrakanIllustration({ className, title }: Props) {
  return (
    <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMax slice" className={className} {...a11y(title)}>
      <rect width="320" height="200" fill="#e9b48b" />
      <circle cx="262" cy="46" r="18" fill="#fff" />
      <path d="M40 104L140 46l100 58z" fill="#8d4a33" />
      <path d="M56 104h168v72H56z" fill="#fff" />
      <path d="M56 104h168v9H56z" fill="#e6d3c5" />
      <path d="M182 112h92v64h-92z" fill="#f3e9e1" />
      <path d="M172 104h112v11H172z" fill="#16181d" />
      <path d="M78 128h36v28H78z" fill="#8fb9d8" />
      <path d="M96 128v28" stroke="#fff" strokeWidth="3" />
      <path d="M134 126h28v50h-28z" fill="#16181d" />
      <path d="M196 130h64v46h-64z" fill="#c9b5a6" />
      <path d="M0 176h320v24H0z" fill="#dcc9bb" />
      <path d="M14 176c2-24 10-34 19-34s17 11 19 34z" fill="#3f6b4c" />
    </svg>
  )
}
