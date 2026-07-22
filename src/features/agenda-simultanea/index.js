import { request } from '../../core/apiClient.js'
import { renderSkeletonColumns } from '../../shared/skeleton.js'
import { flagImgHTML } from '../../shared/flag.js'

function extractDateOnly(localDate) {
  return localDate?.split(' ')[0] ?? ''
}

function extractTimeOnly(localDate) {
  return localDate?.split(' ')[1] ?? ''
}

// "MM/DD/YYYY" no ordena bien como string; se convierte a "YYYY-MM-DD"
// solo para poder comparar fechas cronológicamente.
function toSortKey(dateOnly) {
  const [month, day, year] = dateOnly.split('/')
  return `${year}-${month}-${day}`
}

// Agrupa por el día (ignorando la hora) y se queda solo con las fechas
// donde hay 2 o más partidos programados el mismo día, ordenadas por fecha.
function groupBySimultaneousDate(games) {
  const byDate = new Map()

  games.forEach((game) => {
    const dateOnly = extractDateOnly(game.local_date)
    if (!dateOnly) return
    if (!byDate.has(dateOnly)) byDate.set(dateOnly, [])
    byDate.get(dateOnly).push(game)
  })

  return [...byDate.entries()]
    .filter(([, gamesOnDate]) => gamesOnDate.length >= 2)
    .sort((a, b) => toSortKey(a[0]).localeCompare(toSortKey(b[0])))
}

// Monta la Agenda Simultánea dentro de `root`.
export function mountAgendaSimultanea(root) {
  root.innerHTML = `
    <section class="agenda-simultanea">
      <h1>Agenda Simultánea</h1>
      <div class="agenda-simultanea__nav">
        <button type="button" id="agenda-prev" disabled>&larr; Fecha anterior</button>
        <span id="agenda-current-date">Cargando...</span>
        <button type="button" id="agenda-next" disabled>Fecha siguiente &rarr;</button>
      </div>
      <p class="agenda-simultanea__notice" id="agenda-notice"></p>
      <div class="agenda-simultanea__columns" id="agenda-columns">
        ${renderSkeletonColumns(2)}
      </div>
    </section>
  `

  const prevBtn = root.querySelector('#agenda-prev')
  const nextBtn = root.querySelector('#agenda-next')
  const dateLabelEl = root.querySelector('#agenda-current-date')
  const noticeEl = root.querySelector('#agenda-notice')
  const columnsEl = root.querySelector('#agenda-columns')

  let simultaneousDates = [] // [ [dateOnly, games[]], ... ] ya ordenado
  let teamsById = new Map()
  let currentIndex = 0

  // Snapshots de cada petición (null = todavía no resuelve). El render
  // real solo ocurre cuando AMBAS ya resolvieron (éxito, stale o error),
  // así se evita mostrar nombres de equipo a medias mientras /get/teams
  // sigue en vuelo.
  let gamesResult = null
  let teamsResult = null

  function teamName(teamId) {
    return teamsById.get(teamId)?.name_en ?? teamId
  }

  function teamFlag(teamId) {
    return flagImgHTML(teamsById.get(teamId))
  }

  function renderColumnsSkeleton() {
    columnsEl.innerHTML = renderSkeletonColumns(2)
  }

  function renderErrorState() {
    dateLabelEl.textContent = '—'
    noticeEl.textContent = ''
    columnsEl.innerHTML =
      '<p class="agenda-simultanea__error">No se pudieron cargar los partidos.</p>'
    prevBtn.disabled = true
    nextBtn.disabled = true
  }

  function renderCurrentDate() {
    if (simultaneousDates.length === 0) {
      dateLabelEl.textContent = '—'
      columnsEl.innerHTML =
        '<p class="agenda-simultanea__error">No hay fechas con partidos simultáneos.</p>'
      prevBtn.disabled = true
      nextBtn.disabled = true
      return
    }

    const [dateOnly, gamesOnDate] = simultaneousDates[currentIndex]
    dateLabelEl.textContent = dateOnly

    columnsEl.innerHTML = gamesOnDate
      .map(
        (game) => `
          <div class="agenda-simultanea__column">
            <div class="agenda-simultanea__time">${extractTimeOnly(game.local_date)}</div>
            <div class="agenda-simultanea__match">
              <span>${teamFlag(game.home_team_id)}${teamName(game.home_team_id)}</span>
              <strong>${game.home_score ?? '-'} : ${game.away_score ?? '-'}</strong>
              <span>${teamFlag(game.away_team_id)}${teamName(game.away_team_id)}</span>
            </div>
          </div>
        `
      )
      .join('')

    prevBtn.disabled = currentIndex === 0
    nextBtn.disabled = currentIndex === simultaneousDates.length - 1
  }

  // Cambiar de fecha es puramente síncrono (índice + re-render sobre datos
  // ya cargados en memoria, sin red), así que clics rápidos en prev/next no
  // pueden entrelazarse con nada asíncrono: cada click handler termina de
  // correr antes de que el siguiente se procese.
  prevBtn.addEventListener('click', () => {
    if (currentIndex > 0) {
      currentIndex -= 1
      renderCurrentDate()
    }
  })

  nextBtn.addEventListener('click', () => {
    if (currentIndex < simultaneousDates.length - 1) {
      currentIndex += 1
      renderCurrentDate()
    }
  })

  function tryRender() {
    // Mientras cualquiera de las dos siga sin resolver, se deja el
    // skeleton puesto desde el montaje inicial: nunca pantalla en blanco.
    if (gamesResult === null || teamsResult === null) return

    if (gamesResult.status === 'error') {
      renderErrorState()
      return
    }

    teamsById = teamsResult.status === 'ok' ? teamsResult.teamsById : new Map()
    simultaneousDates = gamesResult.simultaneousDates
    currentIndex = 0
    renderCurrentDate()
    noticeEl.textContent = gamesResult.stale
      ? 'Datos no actualizados: mostrando la última copia guardada.'
      : ''
  }

  async function loadTeams() {
    try {
      const { data } = await request('/get/teams')
      teamsResult = {
        status: 'ok',
        teamsById: new Map((data.teams ?? []).map((team) => [team.id, team])),
      }
    } catch {
      // Sin nombres reales disponibles: teamName() cae de vuelta al ID.
      teamsResult = { status: 'error' }
    }
    tryRender()
  }

  async function loadGames() {
    try {
      const { data, stale } = await request('/get/games')
      gamesResult = {
        status: 'ok',
        simultaneousDates: groupBySimultaneousDate(data.games ?? []),
        stale,
      }
    } catch {
      gamesResult = { status: 'error' }
    }
    tryRender()
  }

  renderColumnsSkeleton()
  loadTeams()
  loadGames()
}
