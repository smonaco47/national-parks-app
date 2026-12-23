import 'leaflet/dist/leaflet.css'
import { CircleMarker, MapContainer, Rectangle, TileLayer } from 'react-leaflet'
import type { Park } from '../types'

export const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

/** Park location: its bounding box (when known) and centre point. Renders nothing without coordinates. */
export function DetailMap({ park }: { park: Park }) {
  const { center_lat, center_lon, north, south, east, west } = park
  if (center_lat === null || center_lon === null) {
    return <p className="muted">No coordinates available for this park.</p>
  }
  const bounds =
    north !== null && south !== null && east !== null && west !== null
      ? ([
          [south, west],
          [north, east],
        ] as [[number, number], [number, number]])
      : null
  return (
    <MapContainer
      className="map"
      {...(bounds
        ? { bounds, boundsOptions: { padding: [30, 30] } }
        : { center: [center_lat, center_lon], zoom: 10 })}
    >
      <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
      {bounds && <Rectangle bounds={bounds} pathOptions={{ weight: 1 }} />}
      <CircleMarker
        center={[center_lat, center_lon]}
        radius={7}
        pathOptions={{ color: '#166534', fillOpacity: 0.9 }}
      />
    </MapContainer>
  )
}
