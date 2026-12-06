// Vyhledávání adres (Photon / OpenStreetMap) a výpočet trasy (OSRM). Bez API klíče.
// Hledá se jen v Česku a Německu (bbox + filtr podle kódu země).

const PHOTON = 'https://photon.komoot.io/api/'
const OSRM = 'https://router.project-osrm.org/route/v1/driving'
const BBOX = '5.8,47.2,18.9,55.1' // CZ + DE
export const COUNTRIES = ['CZ', 'DE']

export function labelOf(p) {
  const street = [p.street, p.housenumber].filter(Boolean).join(' ')
  const city = p.city || p.town || p.village || p.district
  const place = [p.postcode, city].filter(Boolean).join(' ')
  const head = p.name && p.name !== city && p.name !== p.street ? p.name : ''
  const parts = [head, street, place].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i)
  if (parts.length === 1 && p.state && p.state !== parts[0]) parts.push(p.state) // např. „Brno, Jihomoravský kraj“
  return parts.join(', ') || p.name || ''
}

export async function searchPlaces(query, signal) {
  const url = `${PHOTON}?q=${encodeURIComponent(query)}&limit=10&bbox=${BBOX}`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error('Vyhledávání adres je teď nedostupné.')
  const json = await res.json()
  const seen = new Set()
  return json.features
    .filter((f) => COUNTRIES.includes(f.properties.countrycode))
    .map((f) => ({
      label: labelOf(f.properties),
      country: f.properties.countrycode,
      lon: f.geometry.coordinates[0],
      lat: f.geometry.coordinates[1],
      id: `${f.properties.osm_type}${f.properties.osm_id}`,
    }))
    .filter((p) => p.label && !seen.has(p.label + p.country) && seen.add(p.label + p.country))
    .slice(0, 6)
}

export async function routeDistance(from, to, signal) {
  const url = `${OSRM}/${from.lon},${from.lat};${to.lon},${to.lat}?overview=false`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error('Výpočet trasy se nepodařil.')
  const json = await res.json()
  if (json.code !== 'Ok' || !json.routes?.length) throw new Error('Mezi zadanými místy se nepodařilo najít silniční trasu.')
  const r = json.routes[0]
  return { km: r.distance / 1000, hours: r.duration / 3600 }
}
