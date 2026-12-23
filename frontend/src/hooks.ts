import { useEffect, useState } from 'react'

interface AsyncState<T> {
  key: string
  data?: T
  error?: Error
}

/** `value` once it has stopped changing for `delay` ms. */
export function useDebounced<T>(value: T, delay = 300) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return settled
}

/** Run `load` whenever `key` changes. `loading` is derived, so no state is set synchronously. */
export function useAsync<T>(load: () => Promise<T>, key: string) {
  const [state, setState] = useState<AsyncState<T>>({ key: '' })

  useEffect(() => {
    let cancelled = false
    load().then(
      (data) => !cancelled && setState({ key, data }),
      (error: Error) => !cancelled && setState({ key, error }),
    )
    return () => {
      cancelled = true
    }
    // `key` stands in for everything `load` closes over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const settled = state.key === key
  return {
    data: settled ? state.data : undefined,
    error: settled ? state.error : undefined,
    loading: !settled,
  }
}
