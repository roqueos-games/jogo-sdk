// Tudo em pixels CSS da viewport de layout. Uma janela que já começa
// abaixo da barra de status não deve afastar seus controles duas vezes.
const lados = ['top', 'right', 'bottom', 'left']
export function areaSeguraDoJogo(insets, palco, viewport) {
  const folga = {
    top: palco.top,
    right: viewport.width - palco.right,
    bottom: viewport.height - palco.bottom,
    left: palco.left,
  }
  return Object.fromEntries(
    lados.map((lado) => [lado, Math.max(0, (insets[lado] || 0) - (folga[lado] || 0))]),
  )
}

// Um iframe não herda as propriedades CSS da página. Propague só os
// quatro valores numéricos publicados pelo host para um jogo da mesma origem.
export function acompanharAreaSeguraDoFrame(frame) {
  const win = frame.ownerDocument.defaultView
  let ativo = true
  function atualizar() {
    const raiz = ativo && frame.contentDocument?.documentElement
    if (!raiz) return
    const css = win.getComputedStyle(frame)
    for (const lado of lados) {
      const nome = '--ros-jogo-safe-' + lado
      const valor = css.getPropertyValue(nome).trim()
      const px = /^\d+(?:\.\d+)?px$/.test(valor) ? valor : ''
      if (raiz.style.getPropertyValue(nome) !== px) raiz.style.setProperty(nome, px)
    }
  }
  const mudancas = new win.MutationObserver(atualizar)
  for (let el = frame; el; el = el.parentElement) {
    mudancas.observe(el, { attributes: true, attributeFilter: ['style', 'class'] })
  }
  const tamanho = win.ResizeObserver && new win.ResizeObserver(atualizar)
  tamanho?.observe(frame)
  frame.addEventListener('load', atualizar)
  atualizar()
  return () => {
    if (!ativo) return
    ativo = false
    frame.removeEventListener('load', atualizar)
    mudancas.disconnect()
    tamanho?.disconnect()
  }
}
