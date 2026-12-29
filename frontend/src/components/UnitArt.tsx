import type { Unit } from '../lib/catalog'
import { KontrakanIllustration, KosIllustration } from './illustrations'

/** Foto sampul, atau ilustrasi kalau fotonya belum ada. */
export function UnitArt({ unit, className }: { unit: Pick<Unit, 'cover_url' | 'name'> & { property: Pick<Unit['property'], 'type' | 'name'> }; className: string }) {
  if (unit.cover_url) {
    return <img src={unit.cover_url} alt={`${unit.name}, ${unit.property.name}`} loading="lazy" className={`${className} object-cover`} />
  }
  const Art = unit.property.type === 'kos' ? KosIllustration : KontrakanIllustration
  return <Art className={className} />
}
