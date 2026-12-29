import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { formatRupiah, formatShortPrice } from '../lib/catalog'
import { groupByProperty, type MapUnit } from '../lib/mapGroups'

/** Dimuat terpisah (lazy), supaya halaman tanpa peta tidak ikut mengunduh Leaflet. */
export default function UnitMap({ units, className }: { units: MapUnit[]; className: string }) {
  const element = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const map = L.map(element.current!, { scrollWheelZoom: false })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">Kontributor OpenStreetMap</a>',
    }).addTo(map)

    map.attributionControl.setPrefix(false)

    const groups = groupByProperty(units)
    for (const group of groups) {
      const label = document.createElement('span')
      label.textContent = group.units.length > 1 ? `${formatShortPrice(group.lowestPrice)}+` : formatShortPrice(group.lowestPrice)
      L.marker([group.latitude, group.longitude], {
        icon: L.divIcon({ html: label, className: 'map-pin', iconSize: undefined }),
        title: group.name,
        alt: `${group.name}, mulai ${formatRupiah(group.lowestPrice)}`,
      })
        .bindPopup(popup(group.name, group.units, navigate), { offset: [0, -14] })
        .addTo(map)
    }

    const points = groups.map((g) => [g.latitude, g.longitude] as [number, number])
    if (points.length === 1) map.setView(points[0], 16)
    else map.fitBounds(points, { padding: [56, 56], maxZoom: 16 })
    return () => void map.remove()
  }, [units, navigate])

  return <div ref={element} role="region" aria-label="Peta lokasi" className={`isolate bg-surface ${className}`} />
}

// Isi popup disusun lewat textContent, bukan HTML mentah, jadi nama properti
// tidak bisa menyisipkan skrip.
function popup(name: string, units: MapUnit[], navigate: (to: string) => void) {
  const box = document.createElement('div')
  const title = document.createElement('strong')
  title.textContent = name
  box.append(title)
  for (const unit of units) {
    const href = `/hunian/${unit.slug}`
    const link = document.createElement('a')
    link.href = href
    link.className = 'map-link'
    link.textContent = `${unit.name}, ${formatRupiah(unit.monthly_price)}`
    link.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return
      e.preventDefault()
      navigate(href)
    })
    box.append(link)
  }
  return box
}
