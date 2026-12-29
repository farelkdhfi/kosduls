import type { Unit } from './catalog'

export type MapUnit = Pick<Unit, 'slug' | 'name' | 'monthly_price'> & {
  property: Pick<Unit['property'], 'slug' | 'name' | 'latitude' | 'longitude'>
}

export type MapGroup = { name: string; latitude: number; longitude: number; lowestPrice: number; units: MapUnit[] }

/** Kamar di properti yang sama berada di titik yang sama, jadi cukup satu penanda. */
export function groupByProperty(units: MapUnit[]): MapGroup[] {
  const groups = new Map<string, MapGroup>()
  for (const unit of units) {
    const { slug, name, latitude, longitude } = unit.property
    if (latitude === null || longitude === null) continue
    const group = groups.get(slug)
    if (group) {
      group.units.push(unit)
      group.lowestPrice = Math.min(group.lowestPrice, unit.monthly_price)
    } else {
      groups.set(slug, { name, latitude, longitude, lowestPrice: unit.monthly_price, units: [unit] })
    }
  }
  return [...groups.values()]
}
