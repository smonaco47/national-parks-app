import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { makePark } from '../fixtures'
import { DetailMap } from './DetailMap'
import { HeatMap } from './HeatMap'

// Leaflet needs a real browser, so replace the components with plain elements that expose their props.
vi.mock('react-leaflet', () => {
  const box =
    (name: string) =>
    ({ children, ...props }: { children?: ReactNode } & Record<string, unknown>) => (
      <div data-testid={name} data-props={JSON.stringify(props)}>
        {children}
      </div>
    )
  return {
    MapContainer: box('map'),
    TileLayer: box('tiles'),
    Rectangle: box('rectangle'),
    CircleMarker: box('marker'),
    Popup: box('popup'),
  }
})

describe('DetailMap', () => {
  it('draws the bounding box and centre point', () => {
    render(<DetailMap park={makePark()} />)
    expect(screen.getByTestId('rectangle')).toBeInTheDocument()
    expect(screen.getByTestId('marker')).toBeInTheDocument()
  })

  it('centres on the point when there is no bounding box', () => {
    render(<DetailMap park={makePark({ west: null })} />)
    expect(screen.queryByTestId('rectangle')).not.toBeInTheDocument()
    expect(screen.getByTestId('map').dataset.props).toContain('"center":[44.2,-68.3]')
  })

  it('explains when there are no coordinates', () => {
    render(<DetailMap park={makePark({ center_lat: null, center_lon: null })} />)
    expect(screen.getByText(/No coordinates/)).toBeInTheDocument()
  })
})

describe('HeatMap', () => {
  it('colours markers by value, greys out missing data and skips unlocated parks', () => {
    const parks = [
      makePark({ unit_code: 'LOW', value: 10 }),
      makePark({ unit_code: 'HIGH', value: 100000 }),
      makePark({ unit_code: 'NONE', value: null }),
      makePark({ unit_code: 'LOST', center_lat: null, center_lon: null }),
    ]
    render(
      <MemoryRouter>
        <HeatMap parks={parks} />
      </MemoryRouter>,
    )
    const colors = screen
      .getAllByTestId('marker')
      .map((m) => JSON.parse(m.dataset.props ?? '{}').pathOptions.color)
    expect(colors).toEqual(['hsl(240, 80%, 48%)', 'hsl(0, 80%, 48%)', '#9ca3af'])
    expect(screen.getAllByRole('link', { name: 'View details' })[0]).toHaveAttribute(
      'href',
      '/parks/LOW',
    )
  })
})
