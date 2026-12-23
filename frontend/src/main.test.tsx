import { screen } from '@testing-library/react'

vi.mock('./App', () => ({ App: () => <h1>app</h1> }))

it('mounts the app into #root', async () => {
  document.body.innerHTML = '<div id="root"></div>'
  await import('./main')
  expect(await screen.findByRole('heading', { name: 'app' })).toBeInTheDocument()
})
