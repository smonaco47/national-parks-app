import 'leaflet/dist/leaflet.css'
import { Link } from 'react-router-dom'
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet'
import { heatColor } from '../chart'
import { formatNumber, parkName } from '../format'
import type { ParkWithValue } from '../types'
import { TILE_ATTRIBUTION, TILE_URL } from './DetailMap'

const NO_DATA_COLOR = '#9ca3af'

/** All parks as markers coloured by value (blue = low, red = high, grey = no data). */
export function HeatMap({ parks }: { parks: ParkWithValue[] }) {
  const located = parks.filter((p) => p.center_lat !== null && p.center_lon !== null)
  const values = located.flatMap((p) => (p.value === null ? [] : [p.value]))
  const min = Math.min(...values)
  const max = Math.max(...values)

  return (
    <MapContainer className="map map-large" center={[39.5, -98.35]} zoom={4}>
      <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
      {located.map((park) => {
        const color = park.value === null ? NO_DATA_COLOR : heatColor(park.value, min, max)
        return (
          <CircleMarker
            key={park.unit_code}
            center={[park.center_lat as number, park.center_lon as number]}
            radius={8}
            pathOptions={{ color, fillColor: color, fillOpacity: 0.8, weight: 1 }}
          >
            <Popup>
              <strong>{parkName(park)}</strong>
              <br />
              {formatNumber(park.value)}
              <br />
              <Link to={`/parks/${park.unit_code}`}>View details</Link>
            </Popup>
          </CircleMarker>
        )
      })}
    </MapContainer>
  )
}
