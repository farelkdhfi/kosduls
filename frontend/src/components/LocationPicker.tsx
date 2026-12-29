import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef, useState } from 'react'

export type Point = { latitude: number; longitude: number }
type Props = { value: Point | null; onChange: (value: Point | null) => void }

const indonesia: [number, number] = [-2.5, 118]
const rounded = (n: number) => Math.round(n * 1e6) / 1e6

/** Pemilik memilih titik dengan mengetuk peta. Dimuat terpisah (lazy) bersama Leaflet. */
export default function LocationPicker({ value, onChange }: Props) {
  const element = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map>(null)
  const marker = useRef<L.Marker>(null)
  const [problem, setProblem] = useState('')
  const start = useRef(value)
  const report = useRef(onChange)
  useEffect(() => {
    report.current = onChange
  })

  useEffect(() => {
    const m = L.map(element.current!, { scrollWheelZoom: false })
    m.attributionControl.setPrefix(false)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">Kontributor OpenStreetMap</a>',
    }).addTo(m)
    if (start.current) m.setView([start.current.latitude, start.current.longitude], 16)
    else m.setView(indonesia, 4)
    m.on('click', (e) => {
      const { lat, lng } = e.latlng.wrap()
      report.current({ latitude: rounded(lat), longitude: rounded(lng) })
    })
    map.current = m
    return () => {
      m.remove()
      map.current = null
      marker.current = null
    }
  }, [])

  useEffect(() => {
    marker.current?.remove()
    marker.current = null
    if (value && map.current) {
      marker.current = L.marker([value.latitude, value.longitude], {
        icon: L.divIcon({ html: 'Di sini', className: 'map-pin', iconSize: undefined }),
        interactive: false,
      }).addTo(map.current)
    }
  }, [value])

  function useCurrentPosition() {
    setProblem('')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        map.current?.setView([coords.latitude, coords.longitude], 17)
        onChange({ latitude: rounded(coords.latitude), longitude: rounded(coords.longitude) })
      },
      () => setProblem('Lokasi perangkat tidak bisa dibaca. Izinkan akses lokasi di browser, atau pilih titiknya di peta.'),
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }

  const button = 'min-h-10 rounded-control border border-line px-4 text-sm font-semibold transition-colors hover:border-ink'
  return (
    <div>
      <div ref={element} role="region" aria-label="Peta untuk memilih lokasi" className="isolate h-72 rounded-card bg-surface" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={useCurrentPosition} className={button}>
          Pakai lokasi saya sekarang
        </button>
        {value && (
          <button type="button" onClick={() => onChange(null)} className={button}>
            Hapus titik
          </button>
        )}
        <span className="text-sm text-muted">{value ? `${value.latitude}, ${value.longitude}` : 'Belum ada titik'}</span>
      </div>
      {problem && (
        <p role="alert" className="mt-2 text-sm font-medium text-danger">
          {problem}
        </p>
      )}
    </div>
  )
}
