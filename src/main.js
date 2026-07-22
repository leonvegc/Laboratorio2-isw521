import './theme.css'
import './style.css'
import { mountTourSedes } from './features/tour-sedes/index.js'
import { mountMatrizGrupos } from './features/matriz-grupos/index.js'
import { mountAgendaSimultanea } from './features/agenda-simultanea/index.js'
import { mountDashboardFanatico } from './features/dashboard-fanatico/index.js'
import { mountTimelineInfinito } from './features/timeline-infinito/index.js'

const FEATURES = [
  { id: 'tour-sedes', label: 'Tour de Sedes', mount: mountTourSedes },
  { id: 'matriz-grupos', label: 'Matriz de Enfrentamientos', mount: mountMatrizGrupos },
  { id: 'agenda-simultanea', label: 'Agenda Simultánea', mount: mountAgendaSimultanea },
  { id: 'dashboard-fanatico', label: 'Dashboard del Fanático', mount: mountDashboardFanatico },
  { id: 'timeline-infinito', label: 'Timeline Infinito', mount: mountTimelineInfinito },
]

function renderShell(root) {
  root.innerHTML = `
    <nav class="app-nav" id="app-nav"></nav>
    <div id="app-view"></div>
  `

  const nav = root.querySelector('#app-nav')
  const view = root.querySelector('#app-view')

  function activate(featureId) {
    const feature = FEATURES.find((f) => f.id === featureId)
    if (!feature) return

    nav.querySelectorAll('.app-nav__tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.featureId === featureId)
    })
    feature.mount(view)
  }

  FEATURES.forEach((feature) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'app-nav__tab'
    button.textContent = feature.label
    button.dataset.featureId = feature.id
    button.addEventListener('click', () => activate(feature.id))
    nav.appendChild(button)
  })

  activate(FEATURES[0].id)
}

renderShell(document.querySelector('#app'))
