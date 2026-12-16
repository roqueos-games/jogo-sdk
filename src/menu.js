// Um controle por montagem. O jogo nunca recebe uma referência à janela do
// sistema, nem escolhe a sessão que vai fechar.
export function criarMenuDeJogo({ sair, alvo, ativo = () => true, aoMudar = () => {} }) {
  if (typeof sair !== 'function') throw new TypeError('O menu precisa de uma saída')
  let vivo = true
  let nativa = false
  let pendente = false
  let tentou = false
  const doc = alvo?.ownerDocument
  const pode = () => vivo && ativo()
  const cheia = () => !!alvo && doc?.fullscreenElement === alvo
  const sincronizar = () => {
    if (!cheia()) nativa = false
  }
  doc?.addEventListener('fullscreenchange', sincronizar)
  function devolver() {
    if (!nativa || !cheia()) return
    nativa = false
    try {
      doc.exitFullscreen()?.catch(() => {})
    } catch {
      // A aba pode já ter sido descartada.
    }
  }
  async function alternarTelaCheia() {
    if (!pode() || pendente || !doc) return false
    tentou = true
    pendente = true
    try {
      if (cheia()) {
        await doc.exitFullscreen()
      } else if (
        !doc.fullscreenElement &&
        doc.fullscreenEnabled !== false &&
        alvo.requestFullscreen
      ) {
        await alvo.requestFullscreen()
        nativa = cheia()
        if (!pode()) devolver()
      }
    } catch {
      // Na recusa o palco continua ocupando a área do navegador.
    } finally {
      pendente = false
    }
    return cheia()
  }
  function encerrar() {
    vivo = false
    doc?.removeEventListener('fullscreenchange', sincronizar)
    devolver()
  }
  const menu = Object.freeze({
    sair() {
      if (!pode()) return false
      encerrar()
      sair()
      return true
    },
    // Jogos com saída própria avisam ao trocar de tela. Os demais usam o
    // controle de saída fornecido pelo hospedeiro.
    inicio(visivel) {
      if (vivo) aoMudar({ inicio: Boolean(visivel), proprio: true })
    },
  })
  return {
    menu,
    tela: Object.freeze({ alternarTelaCheia, emTelaCheia: cheia }),
    evento(nome) {
      if (!vivo) return
      if (nome === 'game_start' || nome === 'game_restart') {
        aoMudar({ inicio: false })
        if (
          !tentou &&
          !doc?.fullscreenElement &&
          doc?.defaultView?.navigator.userActivation?.isActive
        ) {
          void alternarTelaCheia()
        }
      } else if (['game_abandon', 'game_menu', 'game_end', 'game_over'].includes(nome)) {
        aoMudar({ inicio: true })
      }
    },
    encerrar,
  }
}
