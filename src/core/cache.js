const CACHE_PREFIX = 'wc26_cache_'

function buildKey(endpointKey) {
  return `${CACHE_PREFIX}${endpointKey}`
}

export function setCached(endpointKey, data) {
  const entry = { data, timestamp: Date.now() }
  localStorage.setItem(buildKey(endpointKey), JSON.stringify(entry))
}

export function getCached(endpointKey) {
  const raw = localStorage.getItem(buildKey(endpointKey))
  if (!raw) return null

  try {
    return JSON.parse(raw).data
  } catch {
    return null
  }
}

// Devuelve la antigüedad en ms de la copia cacheada (null si no hay copia),
// para que cada feature decida su propio umbral de "dato viejo".
export function isStale(endpointKey) {
  const raw = localStorage.getItem(buildKey(endpointKey))
  if (!raw) return null

  try {
    const entry = JSON.parse(raw)
    return Date.now() - entry.timestamp
  } catch {
    return null
  }
}
