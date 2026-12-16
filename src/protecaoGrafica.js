// A gravação antecede a primeira alocação de GPU. Um processo morto pelo
// sistema não executa finally, pagehide nem o desmontar do hospedeiro.
export function protegerSessaoGrafica(armazenamento, pagina = window) {
  const chave = 'sessaoGrafica-v1'
  const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
  function ler() {
    try {
      return armazenamento.ler(chave)
    } catch {
      return null
    }
  }
  const anterior = ler()
  const modoSeguro = !!anterior
  let ativo = true
  let falhou = false
  function marcar() {
    if (!ativo || falhou) return
    try {
      armazenamento.gravar(chave, id)
    } catch {
      // A janela privada pode negar persistência.
    }
  }
  function falha() {
    if (!ativo || falhou) return
    falhou = true
    try {
      armazenamento.gravar(chave, 'falha')
    } catch {
      // Sem armazenamento o host ainda pode oferecer a recuperação manual.
    }
  }
  function limpar() {
    if (!falhou && ler() === id) {
      try {
        armazenamento.apagar(chave)
      } catch {
        // Uma falha de limpeza prefere a próxima abertura em modo seguro.
      }
    }
  }
  function encerrar() {
    if (!ativo) return
    ativo = false
    pagina.removeEventListener('pagehide', limpar)
    pagina.removeEventListener('pageshow', marcar)
    limpar()
  }
  marcar()
  pagina.addEventListener('pagehide', limpar)
  pagina.addEventListener('pageshow', marcar)
  return { modoSeguro, falha, encerrar }
}
