// Bandera de equipo reutilizable. Si `team` no existe todavía (datos de
// /get/teams aún no disponibles) o no trae `flag`, devuelve cadena vacía
// para no romper el layout con un <img> sin src.
export function flagImgHTML(team) {
  if (!team?.flag) return ''

  const name = team.name_en ?? ''
  return `<img src="${team.flag}" alt="Bandera de ${name}" class="flag-icon" onerror="this.style.display='none'">`
}
