import { test } from 'node:test'
import assert from 'node:assert/strict'
import { protegerSessaoGrafica } from '../src/index.js'
import { armazenamentoDoJogo, armazenamentoEmMemoria } from '../src/host/armazenamento.js'

test('uma interrupção pede recuperação só nesse jogo, e a saída não apaga a carreira', () => {
  const db = armazenamentoEmMemoria()
  const store = armazenamentoDoJogo('corrida', db)
  store.gravar('carreira', '123')
  const abrir = () => protegerSessaoGrafica(store, new EventTarget())
  const a = abrir()
  assert.equal(a.modoSeguro, false)
  const b = abrir()
  assert.equal(b.modoSeguro, true)
  a.encerrar()
  assert.equal(
    protegerSessaoGrafica(armazenamentoDoJogo('outro', db), new EventTarget()).modoSeguro,
    false,
  )
  const c = abrir()
  assert.equal(c.modoSeguro, true)
  c.encerrar()
  assert.equal(abrir().modoSeguro, false)
  assert.equal(store.ler('carreira'), '123')
})
test('retorno do cache da página rearma a proteção, falha gráfica sobrevive a pagehide', () => {
  const db = armazenamentoEmMemoria(),
    store = armazenamentoDoJogo('abc', db),
    win = new EventTarget()
  const a = protegerSessaoGrafica(store, win)
  win.dispatchEvent(new Event('pagehide'))
  assert.equal(db.length, 0)
  win.dispatchEvent(new Event('pageshow'))
  assert.equal(db.length, 1)
  a.falha()
  win.dispatchEvent(new Event('pagehide'))
  a.encerrar()
  assert.equal(protegerSessaoGrafica(store, win).modoSeguro, true)
})
test('não lança em janela sem armazenamento e ignora perda durante descarte', () => {
  const negar = () => {
    throw Error('indisponível')
  }
  const a = protegerSessaoGrafica({ ler: negar, gravar: negar, apagar: negar }, new EventTarget())
  a.encerrar()
  a.falha()
  assert.equal(a.modoSeguro, false)
  const db = armazenamentoEmMemoria(),
    store = armazenamentoDoJogo('abc', db)
  const b = protegerSessaoGrafica(store, new EventTarget())
  b.encerrar()
  b.falha()
  assert.equal(db.length, 0)
})
