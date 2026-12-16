import { test } from 'node:test'
import assert from 'node:assert/strict'
import { areaSeguraDoJogo, acompanharAreaSeguraDoFrame } from '../src/index.js'

test('desconta apenas o espaço já protegido pela janela em cada borda', () => {
  const v = { width: 400, height: 800 }
  const r = { top: 0, right: 400, bottom: 800, left: 0 }
  const a = { top: 59, right: 12, bottom: 34, left: 24 }
  assert.deepEqual(areaSeguraDoJogo(a, r, v), a)
  assert.deepEqual(areaSeguraDoJogo(a, { top: 70, right: 395, bottom: 770, left: 24 }, v), {
    top: 0,
    right: 7,
    bottom: 4,
    left: 0,
  })
  assert.deepEqual(areaSeguraDoJogo({ bottom: 48 }, { ...r, bottom: 752 }, v), {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  })
})
test('sincroniza a área depois da carga, rotação, retorno a zero e desmontagem', () => {
  const dados = new Map()
  const style = {
    getPropertyValue: (k) => dados.get(k) ?? '',
    setProperty: (k, v) => dados.set(k, v),
  }
  let margens = { top: 59, bottom: 34 }
  let mudou
  const win = {
    getComputedStyle: () => ({
      getPropertyValue: (k) => {
        const lado = k.split('-').pop()
        return lado in margens ? margens[lado] + 'px' : ''
      },
    }),
    MutationObserver: class {
      constructor(fn) {
        mudou = fn
      }
      observe() {}
      disconnect() {}
    },
  }
  const frame = Object.assign(new EventTarget(), {
    ownerDocument: { defaultView: win },
    contentDocument: null,
  })
  const parar = acompanharAreaSeguraDoFrame(frame)
  frame.contentDocument = { documentElement: { style } }
  frame.dispatchEvent(new Event('load'))
  assert.equal(dados.get('--ros-jogo-safe-top'), '59px')
  margens = { left: 48, right: 46, top: 0, bottom: 20 }
  mudou()
  assert.deepEqual(
    ['left', 'right', 'top', 'bottom'].map((l) => dados.get('--ros-jogo-safe-' + l)),
    ['48px', '46px', '0px', '20px'],
  )
  frame.contentDocument = null
  mudou()
  parar()
  frame.contentDocument = { documentElement: { style } }
  margens = { top: 90 }
  mudou()
  frame.dispatchEvent(new Event('load'))
  assert.equal(dados.get('--ros-jogo-safe-top'), '0px')
})
