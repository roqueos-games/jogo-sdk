// O navegador continua entregando os toques ao jogo. Só o comportamento
// padrão é cancelado. Preserva teclado, menus de edição e rolagem de painéis.
const edicao =
  'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[data-gestos-nativos]'
const css = `
:where([data-ros-gestos]) {
  -webkit-touch-callout: none;
  -webkit-user-select: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  overscroll-behavior: contain;
  touch-action: pan-x pan-y;
}
:where([data-ros-gestos]) :where(canvas,button,[role="button"],[role="gridcell"]) {
  touch-action: none;
  -webkit-tap-highlight-color: transparent;
}
:where([data-ros-gestos]) :where(img,svg) { -webkit-user-drag: none; }
:where([data-ros-gestos]) :where(${edicao}) {
  -webkit-touch-callout: default;
  -webkit-user-select: text;
  user-select: text;
}
`
export function protegerGestosDoJogo(raiz) {
  const doc = raiz.ownerDocument
  const estilo = doc.createElement('style')
  estilo.textContent = css
  doc.head.appendChild(estilo)
  raiz.setAttribute('data-ros-gestos', '')
  let toque = false
  function inicio(e) {
    toque = e.type === 'touchstart' || e.pointerType === 'touch' || e.pointerType === 'pen'
  }
  function segurar(e) {
    if (e.target?.closest?.(edicao)) return
    if (e.type === 'contextmenu' || e.type === 'dragstart' || e.type === 'selectstart') {
      if (!toque && e.pointerType !== 'touch' && e.pointerType !== 'pen') return
      if (e.type === 'dragstart' && e.target?.closest?.('[draggable="true"]')) return
    }
    if (e.cancelable) e.preventDefault()
  }
  const eventos = ['contextmenu', 'dragstart', 'selectstart', 'gesturestart', 'gesturechange']
  for (const tipo of eventos)
    raiz.addEventListener(tipo, segurar, { capture: true, passive: false })
  raiz.addEventListener('pointerdown', inicio, true)
  raiz.addEventListener('touchstart', inicio, { capture: true, passive: true })

  // Eventos e estilos não atravessam o limite de um documento.
  const filhos = new Map()
  function carregar({ target }) {
    if (target.tagName !== 'IFRAME') return
    filhos.get(target)?.()
    filhos.delete(target)
    const html = target.contentDocument?.documentElement
    if (html) filhos.set(target, protegerGestosDoJogo(html))
  }
  raiz.addEventListener('load', carregar, true)
  raiz.querySelectorAll('iframe').forEach((target) => carregar({ target }))
  return () => {
    for (const tipo of eventos) raiz.removeEventListener(tipo, segurar, { capture: true })
    raiz.removeEventListener('pointerdown', inicio, { capture: true })
    raiz.removeEventListener('touchstart', inicio, { capture: true })
    raiz.removeEventListener('load', carregar, { capture: true })
    for (const parar of filhos.values()) parar()
    filhos.clear()
    raiz.removeAttribute('data-ros-gestos')
    estilo.remove()
  }
}
