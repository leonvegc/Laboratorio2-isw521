import { getCached, setCached } from './cache.js'
import { waitWithCountdown } from './retryCountdown.js'

const BASE_URL = 'https://worldcup26.ir'
const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000] // 1s, 2s, 4s, 8s
const RETRYABLE_STATUSES = [429, 500]

// Cliente HTTP central. La API del Mundial 2026 no requiere autenticación,
// así que no se agrega ningún header de Authorization.
//
// options.onRetryCountdown, si se pasa, recibe { endpoint, attempt, secondsLeft }
// en cada tick del countdown, para que la feature que llamó pinte su propio
// contador visible sin que este archivo conozca nada de la UI.
export async function request(endpoint, options = {}) {
  const { onRetryCountdown, ...fetchOptions } = options
  const url = `${BASE_URL}${endpoint}`
  const maxRetries = RETRY_DELAYS_MS.length
  let lastError = null

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let response = null

    try {
      response = await fetch(url, fetchOptions)
    } catch (networkError) {
      lastError = networkError
    }

    if (response) {
      if (response.ok) {
        const data = await response.json()
        setCached(endpoint, data)
        return { data, stale: false }
      }

      if (!RETRYABLE_STATUSES.includes(response.status)) {
        // Error no recuperable (404, 400, etc.): no tiene sentido
        // reintentar ni devolver caché, se propaga de inmediato.
        throw new Error(`Request failed with status ${response.status}`)
      }

      lastError = new Error(`Request failed with status ${response.status}`)
    }

    const isLastAttempt = attempt === maxRetries
    if (isLastAttempt) break

    const delay = RETRY_DELAYS_MS[attempt]
    await waitWithCountdown(delay, (secondsLeft) => {
      onRetryCountdown?.({ endpoint, attempt: attempt + 1, secondsLeft })
    })
  }

  const cached = getCached(endpoint)
  if (cached !== null) {
    return { data: cached, stale: true }
  }

  throw lastError
}
