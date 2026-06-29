export async function apiFetch<T>(
  url: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  })

  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const data = await res.json()
      if (data?.error) message = data.error
      else if (data?.message) message = data.message
    } catch {
      // ignore JSON parse errors
    }
    const err = new Error(message) as Error & { status?: number }
    err.status = res.status
    throw err
  }

  return res.json() as Promise<T>
}
