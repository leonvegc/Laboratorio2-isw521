import { request } from '../../core/apiClient.js'
import { renderSkeletonColumns } from '../../shared/skeleton.js'
import { flagImgHTML } from '../../shared/flag.js'

// Clave propia, separada a propósito del prefijo "wc26_cache_" que usa
// cache.js: esto es preferencia del usuario (permanente), no una copia
// temporal de una respuesta de red.
const FAVORITE_TEAM_STORAGE_KEY = 'wc26_favorite_team_id'

function readFavoriteTeamId() {
  return localStorage.getItem(FAVORITE_TEAM_STORAGE_KEY) || ''
}

function saveFavoriteTeamId(teamId) {
  localStorage.setItem(FAVORITE_TEAM_STORAGE_KEY, teamId)
}

// Genera un tono determinístico a partir del id del equipo, para no
// depender de que la API traiga un color propio por selección.
function hashToHue(value) {
  let hash = 0
  for (const char of String(value)) {
    hash = (hash * 31 + char.charCodeAt(0)) % 360
  }
  return hash
}

function applyAccentTheme(el, teamId) {
  const hue = hashToHue(teamId)
  el.style.setProperty('--accent-color', `hsl(${hue}, 70%, 45%)`)
  el.style.setProperty('--accent-bg', `hsl(${hue}, 70%, 95%)`)
}

function findTeamStanding(groups, teamId) {
  for (const group of groups) {
    const entry = group.teams.find((t) => t.team_id === teamId)
    if (!entry) continue

    const ranked = [...group.teams].sort((a, b) => {
      if (Number(b.pts) !== Number(a.pts)) return Number(b.pts) - Number(a.pts)
      return Number(b.gd) - Number(a.gd)
    })
    const position = ranked.findIndex((t) => t.team_id === teamId) + 1

    return { groupName: group.name, entry, position, size: group.teams.length }
  }
  return null
}

// Monta el Dashboard del Fanático Incondicional dentro de `root`.
export function mountDashboardFanatico(root) {
  // Se lee localStorage de forma SÍNCRONA, antes de tocar la red: así el
  // primer render ya sabe cuál es el equipo guardado (o que no hay
  // ninguno) sin depender de que la API responda primero.
  let favoriteTeamId = readFavoriteTeamId()

  root.innerHTML = `
    <section class="dashboard-fanatico" id="dashboard-fanatico-root">
      <h1>Dashboard del Fanático Incondicional</h1>
      <div class="dashboard-fanatico__selector-row">
        <label for="dashboard-fanatico-select">Tu equipo favorito:</label>
        <span id="dashboard-fanatico-flag-preview"></span>
        <select id="dashboard-fanatico-select" disabled>
          <option>Cargando equipos...</option>
        </select>
      </div>
      <p class="dashboard-fanatico__notice" id="dashboard-fanatico-notice"></p>
      <div id="dashboard-fanatico-content">
        ${
          favoriteTeamId
            ? renderSkeletonColumns(1)
            : '<p class="dashboard-fanatico__empty">Selecciona tu equipo favorito para ver su dashboard.</p>'
        }
      </div>
    </section>
  `

  const dashboardRootEl = root.querySelector('#dashboard-fanatico-root')
  const selectEl = root.querySelector('#dashboard-fanatico-select')
  const flagPreviewEl = root.querySelector('#dashboard-fanatico-flag-preview')
  const noticeEl = root.querySelector('#dashboard-fanatico-notice')
  const contentEl = root.querySelector('#dashboard-fanatico-content')

  // Snapshots de cada petición (null = todavía no resuelve). Igual que en
  // las otras features, el contenido real solo se pinta cuando las tres
  // ya resolvieron (éxito, stale o error), para no mezclar datos a medias.
  let teamsResult = null
  let gamesResult = null
  let groupsResult = null
  let selectorPopulated = false

  if (favoriteTeamId) {
    applyAccentTheme(dashboardRootEl, favoriteTeamId)
  }

  function populateSelectorIfReady() {
    if (selectorPopulated) return

    if (teamsResult.status !== 'ok') {
      selectEl.innerHTML = '<option value="">No se pudieron cargar los equipos</option>'
      selectEl.disabled = true
      return
    }

    const teams = [...teamsResult.teamsById.values()].sort((a, b) =>
      a.name_en.localeCompare(b.name_en)
    )

    selectEl.innerHTML =
      '<option value="">-- Elige un equipo --</option>' +
      teams
        .map((team) => `<option value="${team.id}">${team.name_en} (${team.fifa_code})</option>`)
        .join('')

    if (favoriteTeamId) {
      selectEl.value = favoriteTeamId
    }

    selectEl.disabled = false
    selectorPopulated = true
  }

  function renderDashboard() {
    if (!favoriteTeamId) {
      flagPreviewEl.innerHTML = ''
      contentEl.innerHTML =
        '<p class="dashboard-fanatico__empty">Selecciona tu equipo favorito para ver su dashboard.</p>'
      return
    }

    applyAccentTheme(dashboardRootEl, favoriteTeamId)

    const teamsById = teamsResult.status === 'ok' ? teamsResult.teamsById : new Map()
    const team = teamsById.get(favoriteTeamId)
    const teamLabel = team ? `${team.name_en} (${team.fifa_code})` : favoriteTeamId
    const teamFlag = flagImgHTML(team)

    // <option> nativo no puede mostrar <img> dentro del <select> (limitación
    // del navegador, no una elección de diseño): la bandera del equipo
    // elegido se muestra aparte, junto al selector, y se actualiza cada vez
    // que cambia la selección.
    flagPreviewEl.innerHTML = teamFlag

    const games =
      gamesResult.status === 'ok'
        ? gamesResult.games.filter(
            (game) => game.home_team_id === favoriteTeamId || game.away_team_id === favoriteTeamId
          )
        : []

    const standing =
      groupsResult.status === 'ok' ? findTeamStanding(groupsResult.groups, favoriteTeamId) : null

    const standingHTML = standing
      ? `
        <div class="dashboard-fanatico__standing">
          <h2>Posición en el Grupo ${standing.groupName}</h2>
          <p>
            #${standing.position} de ${standing.size} — ${standing.entry.pts} pts
            (GF ${standing.entry.gf} / GC ${standing.entry.ga})
          </p>
        </div>
      `
      : '<p class="dashboard-fanatico__empty">Sin datos de posición disponibles.</p>'

    const gamesHTML = games.length
      ? `<ul class="dashboard-fanatico__game-list">${games
          .map((game) => {
            const isHome = game.home_team_id === favoriteTeamId
            const opponent = isHome ? game.away_team_name_en : game.home_team_name_en
            const score = `${game.home_score ?? '-'} : ${game.away_score ?? '-'}`
            return `<li>${isHome ? 'vs' : '@'} ${opponent} — ${score} <span class="dashboard-fanatico__game-date">${game.local_date ?? ''}</span></li>`
          })
          .join('')}</ul>`
      : '<p class="dashboard-fanatico__empty">Sin partidos registrados para este equipo.</p>'

    contentEl.innerHTML = `
      <h2 class="dashboard-fanatico__team-name">${teamFlag}${teamLabel}</h2>
      ${standingHTML}
      <h3>Partidos</h3>
      ${gamesHTML}
    `
  }

  function tryRender() {
    if (teamsResult === null || gamesResult === null || groupsResult === null) return

    populateSelectorIfReady()

    const results = [teamsResult, gamesResult, groupsResult]
    const anyStale = results.some((result) => result.status === 'ok' && result.stale)
    const allFailedHard = results.every((result) => result.status === 'error')

    if (favoriteTeamId && allFailedHard) {
      // Único caso en el que no hay nada que mostrar: sin red Y sin
      // ninguna copia cacheada de ningún endpoint.
      contentEl.innerHTML =
        '<p class="dashboard-fanatico__error">No se pudo cargar el dashboard: sin conexión y sin datos guardados.</p>'
      return
    }

    renderDashboard()
    noticeEl.textContent = anyStale
      ? 'Datos no actualizados: mostrando la última copia guardada de tu equipo.'
      : ''
  }

  selectEl.addEventListener('change', (event) => {
    favoriteTeamId = event.target.value
    saveFavoriteTeamId(favoriteTeamId)
    // Cambiar de equipo es puramente cliente: /get/games y /get/groups ya
    // están cargados completos en memoria, solo se vuelve a filtrar.
    renderDashboard()
  })

  async function loadTeams() {
    try {
      const { data, stale } = await request('/get/teams')
      teamsResult = {
        status: 'ok',
        teamsById: new Map((data.teams ?? []).map((team) => [team.id, team])),
        stale,
      }
    } catch {
      teamsResult = { status: 'error' }
    }
    tryRender()
  }

  async function loadGames() {
    try {
      const { data, stale } = await request('/get/games')
      gamesResult = { status: 'ok', games: data.games ?? [], stale }
    } catch {
      gamesResult = { status: 'error' }
    }
    tryRender()
  }

  async function loadGroups() {
    try {
      const { data, stale } = await request('/get/groups')
      groupsResult = { status: 'ok', groups: data.groups ?? [], stale }
    } catch {
      groupsResult = { status: 'error' }
    }
    tryRender()
  }

  // Los tres recursos se piden por separado y en paralelo; ninguno bloquea
  // a los otros dos.
  loadTeams()
  loadGames()
  loadGroups()
}
