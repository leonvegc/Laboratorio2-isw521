import { request } from '../../core/apiClient.js'
import { flagImgHTML } from '../../shared/flag.js'

const PENDING_LABEL = 'Pendiente'

// Monta la Matriz de Enfrentamientos por Grupo dentro de `root`.
export function mountMatrizGrupos(root) {
  root.innerHTML = `
    <section class="matriz-grupos">
      <h1>Matriz de Enfrentamientos por Grupo</h1>
      <p class="matriz-grupos__notice" id="matriz-grupos-notice"></p>
      <div id="matriz-grupos-content">
        <p>Cargando grupos...</p>
      </div>
    </section>
  `

  const contentEl = root.querySelector('#matriz-grupos-content')
  const noticeEl = root.querySelector('#matriz-grupos-notice')

  // cellMap guarda, por cada celda NO diagonal ya dibujada, una referencia
  // directa al <td> indexada por "idEquipoFila|idEquipoColumna". Dos
  // equipos solo pueden coincidir en un único grupo, así que esta clave es
  // única en toda la app aunque no incluya el nombre del grupo. Guardar la
  // referencia real (no volver a hacer querySelector) es lo que permite
  // más adelante tocar solo las celdas afectadas por un partido concreto,
  // sin reconstruir ninguna tabla.
  let cellMap = new Map()
  let matrixBuilt = false

  // Snapshot del último resultado de /get/games (éxito, stale o error).
  // Se aplica a las celdas en cuanto la matriz ya existe, sin importar
  // cuál de las dos peticiones (grupos+equipos vs. games) termine primero.
  let latestGamesResult = null

  function isFinished(game) {
    return String(game.finished).toUpperCase() === 'TRUE'
  }

  function buildMatrixForGroup(group, teamsById) {
    const groupTeams = group.teams
      .map((entry) => teamsById.get(entry.team_id))
      .filter(Boolean)

    const table = document.createElement('table')
    table.className = 'matriz-grupos__table'

    const thead = document.createElement('thead')
    const headRow = document.createElement('tr')
    headRow.appendChild(document.createElement('th'))
    groupTeams.forEach((team) => {
      const th = document.createElement('th')
      th.innerHTML = `${flagImgHTML(team)}${team.fifa_code ?? team.name_en}`
      headRow.appendChild(th)
    })
    thead.appendChild(headRow)
    table.appendChild(thead)

    const tbody = document.createElement('tbody')
    groupTeams.forEach((rowTeam) => {
      const tr = document.createElement('tr')

      const rowHeader = document.createElement('th')
      rowHeader.innerHTML = `${flagImgHTML(rowTeam)}${rowTeam.fifa_code ?? rowTeam.name_en}`
      tr.appendChild(rowHeader)

      groupTeams.forEach((colTeam) => {
        const td = document.createElement('td')

        if (rowTeam.id === colTeam.id) {
          td.className = 'matriz-grupos__cell matriz-grupos__cell--diagonal'
          td.textContent = '—'
          td.setAttribute('aria-disabled', 'true')
        } else {
          td.className = 'matriz-grupos__cell matriz-grupos__cell--pending'
          td.textContent = PENDING_LABEL
          cellMap.set(`${rowTeam.id}|${colTeam.id}`, td)
        }

        tr.appendChild(td)
      })

      tbody.appendChild(tr)
    })
    table.appendChild(tbody)

    const wrapper = document.createElement('div')
    wrapper.className = 'matriz-grupos__group'
    const heading = document.createElement('h2')
    heading.textContent = `Grupo ${group.name}`
    wrapper.appendChild(heading)
    wrapper.appendChild(table)

    return wrapper
  }

  function renderMatrices(groups, teams) {
    const teamsById = new Map(teams.map((team) => [team.id, team]))
    cellMap = new Map()

    contentEl.innerHTML = ''
    const grid = document.createElement('div')
    grid.className = 'matriz-grupos__grid'
    groups.forEach((group) => {
      grid.appendChild(buildMatrixForGroup(group, teamsById))
    })
    contentEl.appendChild(grid)

    matrixBuilt = true
    tryApplyGames()
  }

  function renderMatrixError() {
    contentEl.innerHTML =
      '<p class="matriz-grupos__error">No se pudieron cargar los grupos/equipos.</p>'
  }

  // Toca únicamente las celdas de los partidos ya finalizados; todo lo
  // demás sigue tal cual (sigue en "Pendiente" o sigue mostrando un
  // resultado ya pintado en una pasada anterior).
  function applyGamesToCells(games) {
    games.forEach((game) => {
      if (!isFinished(game)) return

      const homeId = game.home_team_id
      const awayId = game.away_team_id
      const homeScore = game.home_score ?? '-'
      const awayScore = game.away_score ?? '-'

      const cellFromHomeRow = cellMap.get(`${homeId}|${awayId}`)
      if (cellFromHomeRow) {
        cellFromHomeRow.textContent = `${homeScore}-${awayScore}`
        cellFromHomeRow.classList.remove('matriz-grupos__cell--pending')
        cellFromHomeRow.classList.add('matriz-grupos__cell--played')
      }

      const cellFromAwayRow = cellMap.get(`${awayId}|${homeId}`)
      if (cellFromAwayRow) {
        cellFromAwayRow.textContent = `${awayScore}-${homeScore}`
        cellFromAwayRow.classList.remove('matriz-grupos__cell--pending')
        cellFromAwayRow.classList.add('matriz-grupos__cell--played')
      }
    })
  }

  function tryApplyGames() {
    if (!matrixBuilt || latestGamesResult === null) return

    if (latestGamesResult.status === 'error') {
      noticeEl.textContent =
        'No se pudieron cargar los resultados: todos los partidos se muestran como "Pendiente".'
      return
    }

    applyGamesToCells(latestGamesResult.games)
    noticeEl.textContent = latestGamesResult.stale
      ? 'Datos no actualizados: mostrando la última copia de resultados guardada.'
      : ''
  }

  async function loadGroupsAndTeams() {
    try {
      const [groupsResult, teamsResult] = await Promise.all([
        request('/get/groups'),
        request('/get/teams'),
      ])
      renderMatrices(groupsResult.data.groups ?? [], teamsResult.data.teams ?? [])
    } catch {
      renderMatrixError()
    }
  }

  async function loadGames() {
    try {
      const { data, stale } = await request('/get/games')
      latestGamesResult = { status: 'ok', games: data.games ?? [], stale }
    } catch {
      latestGamesResult = { status: 'error' }
    }
    tryApplyGames()
  }

  // Grupos+equipos (para poder dibujar la matriz) y partidos (para llenar
  // los resultados) se piden por separado y en paralelo: un fallo en
  // /get/games nunca impide que la matriz completa se dibuje.
  loadGroupsAndTeams()
  loadGames()
}
