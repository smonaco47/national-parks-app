interface Props {
  loading: boolean
  error?: Error
}

export function Status({ loading, error }: Props) {
  if (error) return <p className="error">Something went wrong: {error.message}</p>
  if (loading) return <p className="muted">Loading…</p>
  return null
}
