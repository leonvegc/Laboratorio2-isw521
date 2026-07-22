import { request } from '../../core/apiClient.js'

const PAGE_SIZE = 10

// "MM/DD/YYYY HH:MM" no ordena bien como string tal cual; se convierte a
// "YYYY-MM-DD HH:MM" solo para poder comparar cronológicamente.
function toSortKey(localDate) {
  const [datePart, timePart] = (localDate ?? '').split(' ')
  const [month, day, year] = (datePart ?? '').split('/')
  return `${year}-${month}-${day} ${timePart ?? ''}`
}

function sortGamesChronologically(games) {
  return [...games].sort((a, b) => toSortKey(a.local_date).localeCompare(toSortKey(b.local_date)))
}

function renderGameItem(game) {
  const li = document.createElement('li')
  li.className = 'timeline-infinito__item'
  li.innerHTML = `
    <span class="timeline-infinito__date">${game.local_date ?? ''}</span>
    <span class="timeline-infinito__match">
      ${game.home_team_name_en} ${game.home_score ?? '-'} : ${game.away_score ?? '-'} ${game.away_team_name_en}
    </span>
  `
  return li
}

// Monta el Timeline Infinito dentro de `root`.
export function mountTimelineInfinito(root) {
  root.innerHTML = `
    <section class="timeline-infinito">
      <h1>Timeline Infinito</h1>
      <div id="timeline-infinito-status"></div>
      <ul class="timeline-infinito__list" id="timeline-infinito-list"></ul>
    </section>
  `

  const statusEl = root.querySelector('#timeline-infinito-status')
  const listEl = root.querySelector('#timeline-infinito-list')

  let sortedGames = []
  let insertedCount = 0
  let sentinelEl = null
  // Referencia ÚNICA al observer activo. Cualquier lugar que vaya a crear
  // uno nuevo primero llama a disconnectObserver(), así nunca hay dos
  // IntersectionObservers vivos al mismo tiempo ni uno vigilando un
  // sentinel que ya fue removido del DOM.
  let observer = null

  function disconnectObserver() {
    if (observer) {
      observer.disconnect()
      observer = null
    }
  }

  function hasMore() {
    return insertedCount < sortedGames.length
  }

  function appendNextBlock() {
    const nextGames = sortedGames.slice(insertedCount, insertedCount + PAGE_SIZE)
    if (nextGames.length === 0) return

    const fragment = document.createDocumentFragment()
    nextGames.forEach((game) => fragment.appendChild(renderGameItem(game)))
    listEl.appendChild(fragment)

    insertedCount += nextGames.length
  }

  // Desconecta cualquier observer previo, quita el sentinel viejo, y si
  // todavía quedan partidos por insertar, coloca un sentinel nuevo al
  // final de la lista y arranca un observer fresco sobre él.
  function placeSentinelAndObserve() {
    disconnectObserver()

    if (sentinelEl) {
      sentinelEl.remove()
      sentinelEl = null
    }

    if (!hasMore()) return

    sentinelEl = document.createElement('li')
    sentinelEl.className = 'timeline-infinito__sentinel'
    listEl.appendChild(sentinelEl)

    observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        appendNextBlock()
        placeSentinelAndObserve()
      })
    })
    observer.observe(sentinelEl)
  }

  // Limpia cualquier resto de un intento anterior (parcial o completo)
  // antes de reinsertar desde cero. Sin esto, un primer intento que ya
  // hubiera insertado algunos bloques antes de fallar dejaría partidos
  // duplicados al reintentar.
  function resetTimelineDOM() {
    disconnectObserver()
    listEl.innerHTML = ''
    sentinelEl = null
    insertedCount = 0
  }

  function startTimeline(games) {
    resetTimelineDOM()
    sortedGames = sortGamesChronologically(games)
    appendNextBlock()
    placeSentinelAndObserve()
  }

  function renderLoading() {
    statusEl.innerHTML = '<p class="timeline-infinito__loading">Cargando partidos...</p>'
  }

  function renderError() {
    disconnectObserver()
    statusEl.innerHTML = `
      <p class="timeline-infinito__error">No se pudieron cargar los partidos.</p>
      <button type="button" class="timeline-infinito__retry" id="timeline-infinito-retry">
        Reintentar
      </button>
    `
    statusEl
      .querySelector('#timeline-infinito-retry')
      .addEventListener('click', () => load())
  }

  async function load() {
    renderLoading()
    try {
      const { data, stale } = await request('/get/games')
      startTimeline(data.games ?? [])
      statusEl.innerHTML = stale
        ? '<p class="timeline-infinito__stale-badge">Datos no actualizados</p>'
        : ''
    } catch {
      // apiClient.js ya agotó sus propios reintentos con backoff y no
      // encontró nada en caché: aquí solo queda avisar y ofrecer un botón
      // de reintento manual, nunca dejar el observer esperando en silencio.
      renderError()
    }
  }

  load()
}
