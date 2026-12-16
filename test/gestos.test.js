import { test } from 'node:test'
import assert from 'node:assert/strict'
import { protegerGestosDoJogo } from '../src/index.js'
test('pressão longa e zoom não interceptam eventos do jogo, edição ou mouse', () => {
  let editar = false
  const raiz = Object.assign(new EventTarget(), {
    ownerDocument: { createElement: () => ({ remove() {} }), head: { appendChild() {} } },
    querySelectorAll: () => [],
    setAttribute() {},
    removeAttribute() {},
    closest: () => editar,
  })
  const parar = protegerGestosDoJogo(raiz)
  const disparar = (tipo, dados = {}) =>
    raiz.dispatchEvent(Object.assign(new Event(tipo, { cancelable: true }), dados))
  assert.equal(disparar('contextmenu'), true)
  assert.equal(disparar('pointerdown', { pointerType: 'touch' }), true)
  assert.equal(disparar('contextmenu'), false)
  assert.equal(disparar('pointermove'), true)
  assert.equal(disparar('selectstart'), false)
  assert.equal(disparar('gesturestart'), false)
  editar = true
  assert.equal(disparar('contextmenu'), true)
  editar = false
  disparar('pointerdown', { pointerType: 'mouse' })
  assert.equal(disparar('contextmenu'), true)
  parar()
  assert.equal(disparar('gesturestart'), true)
})
