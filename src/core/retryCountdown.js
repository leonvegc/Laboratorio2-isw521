// Countdown "en vivo": ejecuta onTick(segundosRestantes) cada segundo
// mientras dura la espera, y resuelve la promesa cuando llega a 0.
// Cualquier feature que le pase un callback puede pintar un contador
// visible sin que apiClient.js sepa nada de la UI.
export function waitWithCountdown(durationMs, onTick) {
  return new Promise((resolve) => {
    let remainingSeconds = Math.ceil(durationMs / 1000)

    onTick?.(remainingSeconds)

    if (remainingSeconds <= 0) {
      resolve()
      return
    }

    const intervalId = setInterval(() => {
      remainingSeconds -= 1
      onTick?.(remainingSeconds)

      if (remainingSeconds <= 0) {
        clearInterval(intervalId)
        resolve()
      }
    }, 1000)
  })
}
