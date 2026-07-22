import { request } from '../../core/apiClient.js'
import { flagImgHTML } from '../../shared/flag.js'

const GAMES_ERROR_MESSAGE = 'No se pudieron cargar los partidos de esta sede.'

// Monta el Tour Virtual de Sedes dentro de `root`.
export function mountTourSedes(root) {
  root.innerHTML = `
    <section class="tour-sedes">
      <h1>Tour Virtual de Sedes</h1>
      <p class="tour-sedes__hint">Elige una sede para ver sus partidos.</p>
      <div class="tour-sedes__grid" id="tour-sedes-stadiums">
        <p>Cargando sedes...</p>
      </div>
      <section class="tour-sedes__games" id="tour-sedes-games">
        <h2>Partidos<span id="tour-sedes-selected-name"></span></h2>
        <div id="tour-sedes-games-content">
          <p>Selecciona una sede para ver sus partidos.</p>
        </div>
      </section>
    </section>
  `

  const stadiumsEl = root.querySelector('#tour-sedes-stadiums')
  const gamesSectionEl = root.querySelector('#tour-sedes-games')
  const selectedNameEl = root.querySelector('#tour-sedes-selected-name')
  const gamesContentEl = root.querySelector('#tour-sedes-games-content')

  // Estado del módulo. `activeButtonEl`/`activeStadiumId` se actualizan de
  // forma síncrona dentro del propio click handler (nunca detrás de un
  // setTimeout ni de un callback de animación), así que en todo momento
  // hay como máximo un botón con la clase "is-active".
  let activeButtonEl = null
  let activeStadiumId = null
  let stadiumsById = new Map()
  let gamesState = { status: 'loading', games: [], stale: false }
  // Solo para banderas: /get/games ya trae el nombre del equipo en texto,
  // pero no la URL de la bandera, así que se cruza con /get/teams por
  // separado. Si esta petición falla, simplemente no se muestran
  // banderas — el nombre en texto (ya presente) no depende de esto.
  let teamsById = new Map()

  function renderStadiums(stadiums) {
    stadiumsById = new Map(stadiums.map((stadium) => [stadium.id, stadium]))
    stadiumsEl.innerHTML = ''

    stadiums.forEach((stadium) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'tour-sedes__card'
      button.dataset.stadiumId = stadium.id
      button.innerHTML = `
        <strong>${stadium.name_en}</strong>
        <span>${stadium.city_en}</span>
      `
      button.addEventListener('click', () => selectStadium(stadium.id, button))
      stadiumsEl.appendChild(button)
    })
  }

  function renderStadiumsError() {
    stadiumsEl.innerHTML =
      '<p class="tour-sedes__error">No se pudieron cargar las sedes.</p>'
  }

  function selectStadium(stadiumId, buttonEl) {
    // Clic repetido sobre la misma sede: solo re-scrollea, no reconstruye nada.
    if (activeStadiumId === stadiumId) {
      gamesSectionEl.scrollIntoView({ behavior: 'smooth' })
      return
    }

    if (activeButtonEl) {
      activeButtonEl.classList.remove('is-active')
    }
    buttonEl.classList.add('is-active')
    activeButtonEl = buttonEl
    activeStadiumId = stadiumId

    const stadium = stadiumsById.get(stadiumId)
    selectedNameEl.textContent = stadium ? `— ${stadium.name_en}` : ''

    renderGamesForActiveStadium()

    // Siempre apunta a la misma sección compartida: si el usuario hace clic
    // en varias sedes seguidas, el navegador solo redirige el scroll suave
    // en curso hacia el mismo destino, nunca "salta" entre secciones distintas.
    gamesSectionEl.scrollIntoView({ behavior: 'smooth' })
  }

  function renderGamesForActiveStadium() {
    if (!activeStadiumId) return

    if (gamesState.status === 'loading') {
      gamesContentEl.innerHTML = '<p>Cargando partidos...</p>'
      return
    }

    if (gamesState.status === 'error') {
      gamesContentEl.innerHTML = `<p class="tour-sedes__error">${GAMES_ERROR_MESSAGE}</p>`
      return
    }

    if (gamesState.status === 'retrying') {
      gamesContentEl.innerHTML = `
        <p class="tour-sedes__retry-countdown">
          Reintentando en ${gamesState.secondsLeft}s... (intento ${gamesState.attempt}/4)
        </p>
      `
      return
    }

    const staleBadge = gamesState.stale
      ? '<span class="tour-sedes__stale-badge">Datos no actualizados</span>'
      : ''

    const matches = gamesState.games.filter(
      (game) => game.stadium_id === activeStadiumId
    )

    if (matches.length === 0) {
      gamesContentEl.innerHTML = `${staleBadge}<p>No hay partidos registrados en esta sede.</p>`
      return
    }

    const rows = matches
      .map((game) => {
        const homeFlag = flagImgHTML(teamsById.get(game.home_team_id))
        const awayFlag = flagImgHTML(teamsById.get(game.away_team_id))
        return `
          <li class="tour-sedes__game">
            <span>${homeFlag}${game.home_team_name_en} ${game.home_score ?? '-'} : ${game.away_score ?? '-'} ${awayFlag}${game.away_team_name_en}</span>
            <span class="tour-sedes__game-date">${game.local_date ?? ''}</span>
          </li>
        `
      })
      .join('')

    gamesContentEl.innerHTML = `${staleBadge}<ul class="tour-sedes__game-list">${rows}</ul>`
  }

  async function loadStadiums() {
    try {
      const { data } = await request('/get/stadiums')
      renderStadiums(data.stadiums ?? [])
    } catch {
      renderStadiumsError()
    }
  }

  async function loadTeams() {
    try {
      const { data } = await request('/get/teams')
      teamsById = new Map((data.teams ?? []).map((team) => [team.id, team]))
    } catch {
      // Sin banderas disponibles: los nombres en texto ya vienen incluidos
      // en /get/games y no dependen de esta petición.
    }
    renderGamesForActiveStadium()
  }

  async function loadGames() {
    try {
      const { data, stale } = await request('/get/games', {
        onRetryCountdown: ({ attempt, secondsLeft }) => {
          gamesState = { status: 'retrying', games: [], stale: false, attempt, secondsLeft }
          renderGamesForActiveStadium()
        },
      })
      gamesState = { status: 'loaded', games: data.games ?? [], stale }
    } catch {
      gamesState = { status: 'error', games: [], stale: false }
    }
    // Si el usuario ya había seleccionado una sede mientras esto cargaba,
    // se re-renderiza con el resultado final (éxito, stale o error).
    renderGamesForActiveStadium()
  }

  // Sedes, partidos y equipos se piden por separado y en paralelo: un
  // fallo en /get/games (o en /get/teams) nunca bloquea el renderizado de
  // los botones de sede.
  loadStadiums()
  loadGames()
  loadTeams()
}
