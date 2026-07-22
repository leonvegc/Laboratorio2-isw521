// Componente de skeleton reutilizable: bloques con animación de "pulso"
// que imitan la forma del contenido real mientras se espera una respuesta.
export function skeletonColumnHTML() {
  return `
    <div class="skeleton-column">
      <div class="skeleton-line skeleton-line--title"></div>
      <div class="skeleton-line"></div>
      <div class="skeleton-line"></div>
      <div class="skeleton-line skeleton-line--short"></div>
    </div>
  `
}

export function renderSkeletonColumns(count = 2) {
  return Array.from({ length: count }, () => skeletonColumnHTML()).join('')
}
