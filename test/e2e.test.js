// O `jogo e2e` abre um jogo de verdade no Chromium e reprova o que não montou (0.11.0).
// Cada caso copia o jogo de exemplo (test/fixtures/e2e/base) para .tmp-teste/, troca o
// main.js por um mutante e roda o caminho inteiro: `yarn dev` numa porta livre, Chromium sem
// janela, espera da raiz, foto. O jogo inteiro tem de passar; cada mutante tem de reprovar
// pelo motivo certo. E2E que nunca reprovou não é e2e.
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { chromiumDisponivel, lerOpcoes, rodarE2E } from '../src/e2e-navegador.mjs'

const SDK = fileURLToPath(new URL('..', import.meta.url))
const BASE = join(SDK, 'test/fixtures/e2e/base')
// Dentro do repo (pasta ignorada), para o jogo de exemplo achar o Playwright do SDK.
const TMP = join(SDK, '.tmp-teste/e2e')

function jogo(nome, main) {
  const pasta = join(TMP, nome)
  rmSync(pasta, { recursive: true, force: true })
  mkdirSync(pasta, { recursive: true })
  cpSync(BASE, pasta, { recursive: true })
  if (main !== undefined) writeFileSync(join(pasta, 'main.js'), main)
  return pasta
}

const rodar = (pasta) => rodarE2E(pasta, { segundos: 0.5, montagem: 5000, log: () => {} })
const erros = (r) => r.viewports.flatMap((v) => v.erros).join('\n')
const original = readFileSync(join(BASE, 'main.js'), 'utf8')

describe('jogo e2e', { timeout: 240000 }, () => {
  test('o jogo que monta e desenha passa, com foto e resultado gravados', async () => {
    const pasta = jogo('ok')
    const r = await rodar(pasta)
    assert.equal(r.ok, true, erros(r))
    assert.deepEqual(
      r.viewports.map((v) => v.nome),
      ['desktop', 'celular'],
    )
    for (const v of r.viewports) assert.ok(existsSync(v.foto), v.foto)
    assert.ok(existsSync(join(pasta, 'artifacts/e2e/resultado.json')))
  })

  test('o harness semeia window.__ROS_E2E__ antes do jogo', async () => {
    const pasta = jogo(
      'semente',
      original.replace(
        "ctx.fillText(window.__ROS_E2E__ ? 'e2e' : 'jogo', 120, 110)",
        "if (!window.__ROS_E2E__) throw new Error('sem __ROS_E2E__')",
      ),
    )
    const r = await rodar(pasta)
    assert.equal(r.ok, true, erros(r))
  })

  test('a página tem câmera falsa: getUserMedia dá o dispositivo de teste, também num agente sem câmera', async () => {
    // O jogo só monta depois de ter a câmera de teste: sem ela, ou falha, ou fica esperando.
    const camera = `const s = await navigator.mediaDevices.getUserMedia({ video: true })
const [t] = s.getVideoTracks()
if (!/fake/i.test(t.label)) throw new Error('câmera de verdade: ' + t.label)
s.getTracks().forEach((x) => x.stop())
${original}`
    const r = await rodar(jogo('camera', camera))
    assert.equal(r.ok, true, erros(r))
  })

  test('mutante: o mount lança erro', async () => {
    const r = await rodar(jogo('lanca', `throw new Error('quebrou no mount')\n${original}`))
    assert.equal(r.ok, false)
    assert.match(erros(r), /pageerror: quebrou no mount/)
    assert.match(erros(r), /não montou/)
  })

  test('mutante: o jogo não monta nada', async () => {
    const r = await rodar(jogo('nada', '// não monta\n'))
    assert.equal(r.ok, false)
    assert.match(erros(r), /não montou: #jogo/)
    assert.match(erros(r), /tela vazia/)
  })

  test('mutante: a raiz ganha só um filho invisível', async () => {
    const oculto = `${original}\ndocument.getElementById('jogo').replaceChildren(Object.assign(document.createElement('div'), { hidden: true }))\n`
    const r = await rodar(jogo('oculto', oculto))
    assert.equal(r.ok, false)
    assert.match(erros(r), /não montou: #jogo/)
  })

  test('mutante: monta, mas escreve erro no console', async () => {
    const r = await rodar(jogo('console', `${original}\nconsole.error('textura sumiu')\n`))
    assert.equal(r.ok, false)
    assert.match(erros(r), /console\.error: textura sumiu/)
  })

  test('mutante: monta, mas a tela fica lisa', async () => {
    const liso = `const d = document.createElement('div')
d.style.cssText = 'width:100%;height:100%;background:#080b16'
document.getElementById('jogo').append(d)
`
    const r = await rodar(jogo('liso', liso))
    assert.equal(r.ok, false)
    assert.match(erros(r), /tela vazia/)
    assert.doesNotMatch(erros(r), /não montou/)
  })

  test('mutante: um arquivo da própria origem some (404)', async () => {
    const r = await rodar(jogo('404', `${original}\nfetch('/textura.png')\n`))
    assert.equal(r.ok, false)
    assert.match(erros(r), /HTTP 404: .*\/textura\.png/)
  })

  test('rodado como script (a cópia de cada jogo) sai 1 no mutante e 0 no jogo inteiro', () => {
    const script = join(SDK, 'src/e2e-navegador.mjs')
    const ok = spawnSync(process.execPath, [script, '--segundos=0.5'], {
      cwd: jogo('script-ok'),
      encoding: 'utf8',
    })
    assert.equal(ok.status, 0, ok.stdout + ok.stderr)
    assert.match(ok.stdout, /ok, o e2e passou/)
    const ruim = spawnSync(process.execPath, [script, '--segundos=0.5'], {
      cwd: jogo('script-ruim', `throw new Error('x')\n`),
      encoding: 'utf8',
    })
    assert.equal(ruim.status, 1, ruim.stdout + ruim.stderr)
    assert.match(ruim.stdout, /REPROVOU/)
  })
})

describe('opções e navegador', () => {
  test('lerOpcoes aceita as quatro opções e recusa o resto', () => {
    assert.deepEqual(lerOpcoes(['--raiz=#app', '--segundos=2']), {
      raiz: '#app',
      segundos: 2,
      saida: 'artifacts/e2e',
    })
    assert.throws(() => lerOpcoes(['--tudo']), /opção desconhecida/)
    assert.throws(() => lerOpcoes(['--segundos=x']), /segundos/)
  })

  test('chromiumDisponivel escolhe a revisão mais nova, headless shell primeiro', () => {
    const pasta = join(TMP, 'navegadores')
    rmSync(pasta, { recursive: true, force: true })
    for (const rel of [
      'chromium-1200/chrome-linux/chrome',
      'chromium_headless_shell-1200/chrome-linux/headless_shell',
      'chromium-1243/chrome-linux/chrome',
      'chromium_headless_shell-1243/chrome-linux/headless_shell',
    ]) {
      mkdirSync(join(pasta, rel, '..'), { recursive: true })
      writeFileSync(join(pasta, rel), '')
    }
    assert.equal(
      chromiumDisponivel(pasta),
      join(pasta, 'chromium_headless_shell-1243/chrome-linux/headless_shell'),
    )
    assert.equal(chromiumDisponivel(join(TMP, 'nao-existe')), null)
  })
})
