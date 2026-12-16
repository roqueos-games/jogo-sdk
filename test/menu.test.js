import test from 'node:test'
import assert from 'node:assert/strict'
import { criarMenuDeJogo } from '../src/menu.js'
import { verificarHost } from '../src/contrato.js'
import { criarHostFalso } from '../src/host/falso.js'

function exemplo(pedir) {
  const eventos = []
  const doc = Object.assign(new EventTarget(), {
    defaultView: { navigator: { userActivation: { isActive: true } } },
    exitFullscreen() {
      this.fullscreenElement = null
    },
  })
  const alvo = {
    ownerDocument: doc,
    async requestFullscreen() {
      await pedir?.()
      doc.fullscreenElement = alvo
    },
  }
  const controle = criarMenuDeJogo({
    alvo,
    sair: () => eventos.push('saiu'),
    aoMudar: (e) => eventos.push(e),
  })
  return { controle, doc, alvo, eventos }
}
test('menu opcional valida o contrato sem mudar hosts antigos', () => {
  const host = criarHostFalso()
  delete host.menu
  assert.ok(verificarHost(host).ok)
  assert.ok(!verificarHost(host, { exigidas: ['menu'] }).ok)
  host.menu = exemplo().controle.menu
  assert.ok(verificarHost(host, { exigidas: ['menu'] }).ok)
  host.menu = { sair() {} }
  assert.ok(!verificarHost(host).ok)
})
test('fechar só a própria sessão, uma vez, sem aceitar chamadas antigas', () => {
  const a = exemplo(),
    b = exemplo()
  a.controle.menu.inicio(true)
  assert.equal(a.controle.menu.sair(), true)
  assert.equal(a.controle.menu.sair(), false)
  a.controle.evento('game_start')
  assert.deepEqual(a.eventos, [{ inicio: true, proprio: true }, 'saiu'])
  b.controle.encerrar()
  assert.equal(b.controle.menu.sair(), false)
  assert.deepEqual(b.eventos, [])
})
test('montagem inativa não fecha janelas', () => {
  const controle = criarMenuDeJogo({ ativo: () => false, sair: () => assert.fail() })
  assert.equal(controle.menu.sair(), false)
})
test('tela cheia recusada e início sem gesto continuam jogáveis', async () => {
  const { controle, doc, eventos } = exemplo(() => {
    throw Error('bloqueada')
  })
  doc.defaultView.navigator.userActivation.isActive = false
  controle.evento('game_start')
  controle.evento('game_menu')
  assert.deepEqual(eventos, [{ inicio: false }, { inicio: true }])
  assert.equal(await controle.tela.alternarTelaCheia(), false)
  controle.menu.sair()
})
test('saída preserva a tela cheia de terceiros e devolve a própria', async () => {
  const a = exemplo(),
    b = exemplo()
  assert.equal(await a.controle.tela.alternarTelaCheia(), true)
  a.controle.menu.sair()
  assert.equal(a.doc.fullscreenElement, null)
  b.doc.fullscreenElement = b.alvo
  b.controle.encerrar()
  assert.equal(b.doc.fullscreenElement, b.alvo)
})
test('saída com solicitação em voo e resposta tardia', async () => {
  const a = exemplo()
  const pedido = a.controle.tela.alternarTelaCheia()
  a.controle.encerrar()
  assert.equal(await pedido, false)
  assert.equal(a.doc.fullscreenElement, null)
})

test('iniciar e reiniciar com um gesto nunca pede tela cheia', async () => {
  let pedidos = 0
  const { controle, eventos, doc } = exemplo(() => pedidos++)
  controle.evento('game_start')
  controle.evento('game_restart')
  assert.equal(pedidos, 0)
  assert.deepEqual(eventos, [{ inicio: false }, { inicio: false }])
  assert.equal(await controle.tela.alternarTelaCheia(), true)
  controle.evento('game_restart')
  assert.equal(pedidos, 1)
  assert.equal(await controle.tela.alternarTelaCheia(), false)
  controle.evento('game_start')
  assert.equal(doc.fullscreenElement, null)
  assert.equal(pedidos, 1)
  controle.encerrar()
})
