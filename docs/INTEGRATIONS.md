# Integrations

_English | [Português](pt-BR/INTEGRACOES.md)_

> **Who it is for:** whoever writes a game against the SDK, implements a host, or wires `jogo check` into a CI.
> **What is here:** the surface the SDK exposes to the outside: how a game uses each capability and each kit, with code, what a host implementer must match, and the machine-readable output of `jogo check`.
> **Where to go for the rest:** the list of entry points and constants, in [REFERENCE.md](REFERENCE.md); why each capability exists, in [`src/contrato.js`](../src/contrato.js) itself, where the reason is part of the contract.

## Contents

1. [The game side: capabilities](#1-the-game-side-capabilities)
2. [Online match: `sala`](#2-online-match-sala)
3. [Live room: `salaAoVivo`](#3-live-room-salaaovivo)
4. [The saved game: `progresso`](#4-the-saved-game-progresso)
5. [Presence and resume: `presenca` and `retomada`](#5-presence-and-resume-presenca-and-retomada)
6. [The 3D model kit](#6-the-3d-model-kit)
7. [Graphics and the settings panel](#7-graphics-and-the-settings-panel)
8. [Sound and the entry screen](#8-sound-and-the-entry-screen)
9. [The host side](#9-the-host-side)
10. [CI: `jogo check --json`](#10-ci-jogo-check---json)
11. [Strict loading and complete scenes](#11-strict-loading-and-complete-scenes-071-to-074)
12. [Public world with combat: `mundo`](#12-public-world-with-combat-mundo-080-and-090)
13. [Session menu: `menu`](#13-session-menu-menu-0100)

The code and its comments are in Portuguese, the project's canonical language; the code blocks below are the same in both languages.

## 1. The game side: capabilities

Mandatory, provided by every host: `identidade`, `avisar`, `audio`, `desempenho`, `metricas`, `placar`, `armazenamento` and `idioma`. Optional, which a game lists in `capacidades` when it cannot live without them: `tela`, `teclado`, `ia`, `sala`, `salaAoVivo`, `progresso`, `retomada` and `presenca` ([`src/contrato.js`](../src/contrato.js)).

`avisar(mensagem, { tipo, fixo })`: `fixo: true` stays on screen until the player closes it, for the notice that must not vanish by itself ("não consegui ler o seu mundo; nada foi gravado por cima").

`ia` is `{ completar, disponivel }` since 0.3.0: `disponivel()` says before the question whether there is a model, and `completar({ sistema, mensagens: [{ papel: 'jogador' | 'modelo', texto }] })` returns text or `null`. The development host has no `ia`, on purpose; in tests:

```js
const host = criarHostFalso({ ia: async (pedido) => 'resposta', iaDisponivel: true })
```

## 2. Online match: `sala`

Since 0.2.0. Two players, one board: one creates the room and gets a five-letter code and a link (the QR), the other joins by code or link, and both exchange state in real time. The game talks to no database; the host keeps the room, and the board state is opaque to it. No account, no room.

```js
const { codigo, link } = await host.sala.criar({ estadoInicial, vez: 'brancas' })
const parar = host.sala.observar(codigo, (sala) => desenhar(sala)) // sala ou null
await host.sala.jogar(codigo, { estado, vez: 'pretas' })

const convite = host.sala.conviteRecebido() // aberto pelo link? o código, ou null
const r = await host.sala.entrar(convite) // { ok } ou { erro: 'nao-encontrada' | 'propria' | 'cheia' | 'sem-conta' }
```

The room arrives with `anfitriao`, `nomeDoAnfitriao`, `convidado`, `nomeDoConvidado`, `situacao` (`esperando`, `jogando`, `encerrada`), `vez`, `estado`, `vencedor` and `anfitriaoSaiu`. A game with a room declares `"capacidades": ["sala"]` and `"aceitaConvite": true` in `jogo.json`.

On the game's `yarn dev`, the development host plays online between two tabs of the same browser: create the room in one tab and open the link (the page itself with `?sala=<código>`) in another new tab. Do not duplicate the tab, which copies `sessionStorage` and becomes the same player. In tests, the fake host plays the other player with `host.disparar('sala', { acao: 'entrar', codigo, uid: 'bia' })`, and `criarHostFalso({ convite: 'ABC23' })` opens the game as if it came from the link.

## 3. Live room: `salaAoVivo`

Since 0.3.0. Many players in the same world in real time: each one's presence, what only the host simulates, the guests' intent queue, the pieces of the world that changed. The host gives the code, the invite link and who the player is, and keeps the room under the node that belongs to that game; the game reads and writes paths **inside the room** (`''` is the whole room) with Realtime Database operations. What each node means belongs to the game; who writes where is decided by the database rules, not the SDK.

```js
const s = host.salaAoVivo
const { codigo, link, eu } = await s.criar({ meta: { region: 'greenwood' } }) // o host põe host, hostName e createdAt
const r = await s.entrar(s.conviteRecebido()) // { ok, meta, eu } ou { erro: 'nao-encontrada' | 'sem-conta' }

await s.gravar(codigo, `players/${eu.uid}`, { x, y, t: s.horaDoServidor() })
await s.aoCair(codigo, `players/${eu.uid}`, 'apagar') // some quando esta janela cair ou fechar
await s.atualizar(codigo, 'blocks', { '3_-7/1234': 5 }) // a chave pode ser um caminho
const chave = await s.empurrar(codigo, 'hits', { m, d, by: eu.uid })

const parar = s.observar(codigo, 'players', (jogadores) => desenhar(jogadores)) // valor ou null
s.observarFilhos(codigo, 'chat', { adicionado: (k, msg) => mostrar(msg) }, { ultimos: 60 })
s.conectado((online) => aviso(online))
s.sair(codigo) // para os ouvintes desta sala; não escreve nada
```

The guarantees, on all three hosts: a path with `.`, `#`, `$`, `[`, `]`, a control character, `..` or an empty segment, and `undefined`, a function, `NaN` or a `Date` anywhere in the value, throw `TypeError` at call time. A refused write (database rule, network, a room this window neither created nor joined) resolves `false`, or `null` for `empurrar`, and never throws. The first delivery of `observar`, `observarFilhos` and `conectado` never happens inside the call. The value comes back the way the database returns it: an empty object disappears, and an array is stored by index and comes back an array when the keys are integers and more than half the indexes are filled.

In tests, the fake host plays the other players and the database rules:

```js
const host = criarHostFalso({
  uid: 'ana',
  // o papel da regra do banco: true recusa (recebe { operacao, codigo, caminho, uid, valor })
  recusar: ({ caminho, uid }) => caminho === 'relogio' && uid !== 'ana',
})
host.disparar('salaAoVivo', { acao: 'criar', codigo: 'ABC23', uid: 'bia', meta: { seed: 1 } })
host.disparar('salaAoVivo', {
  acao: 'gravar',
  codigo: 'ABC23',
  uid: 'bia',
  caminho: 'players/bia',
  valor: { x: 1 },
})
host.disparar('salaAoVivo', { acao: 'aoCair', codigo: 'ABC23', uid: 'bia', caminho: 'players/bia' })
host.disparar('salaAoVivo', { acao: 'cair', uid: 'bia' }) // o que a Bia armou some
host.disparar('conexao', false) // esta janela caiu: roda o que o jogo armou com aoCair
host.arvoreDaSala('ABC23') // a sala inteira, sem passar pelo jogo
```

A game with a live room declares `"capacidades": ["salaAoVivo"]` and `"aceitaConvite": true`.

## 4. The saved game: `progresso`

Since 0.3.0. One document per game, on the player's account. "There is no save" and "I could not read it" are different answers, because confusing them writes an empty world over months of building.

```js
if (host.progresso.disponivel()) {
  try {
    const save = await host.progresso.carregar() // objeto, ou null se não há save
  } catch (erro) {
    // erro.codigo === 'indisponivel': não grave por cima; avise e deixe tentar de novo
    host.avisar('Não consegui ler o seu mundo; nada foi gravado por cima.', {
      tipo: 'erro',
      fixo: true,
    })
  }
}
await host.progresso.salvar({ heroi, updatedAt: Date.now() }, { mesclar: true }) // true ou false
```

`salvar` replaces the document; with `mesclar`, it merges map into map, like Firestore's `merge`. The test hosts refuse with `false` what Firestore refuses: `undefined`, an array inside an array, an object that is not a plain map (and `Date`), an empty field name or one like `__assim__`, and a document over 1 MiB. The development host keeps it in `roqueos:<jogo>:progresso`; the fake host takes `progresso: { salvo, falharLeitura, falharEscrita }`.

## 5. Presence and resume: `presenca` and `retomada`

`presenca` (0.7.0): `entrar({ mapa, pose, aparencia })`, `pose(p)` (the host lets out at most 10 per second and drops the rest), `observar(fn)` (only who is on the same map, without the player), `trocarDeMapa`, `sair` and `conectado`. A map outside `a-z`, `0-9` and hyphen, or a pose without numeric `x` and `y`, is a `TypeError` on the spot. The development host carries presence between tabs over a `BroadcastChannel`; the fake host takes `disparar('presenca', { t: 'entrou' | 'pose' | 'mapa' | 'saiu' | 'conexao', ... })` ([`src/host/presenca.js`](../src/host/presenca.js)).

`retomada` (0.6.0): `estado()` (`'conta'`, `'convidado'` or `'sem-onde'`), `link()` (a single-use link with an expiry to continue on another device, or `null`), `revogar()` and `levarParaConta()`. The game never sees a secret or a code; the code travels in the URL fragment ([`src/contrato.js`](../src/contrato.js)).

## 6. The 3D model kit

Since 0.4.0. `assets/importar.json` lists each model with output, license, source and origin; `jogo assets importar` writes the compressed GLB, pins the original in `assets/source-lock.json` and writes the `ASSETS.md` row with the SHA-256. The game installs the tools as devDependencies: `@gltf-transform/core`, `extensions` and `functions` 4.5.1, `meshoptimizer` 1.1.1 and `sharp` 0.35.4. In the game, `@roqueos-games/jogo-sdk/modelos` loads and lights:

```js
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import {
  perfilDoJogo,
  prepararRenderizador,
  acenderAmbiente,
  criarCarregador,
} from '@roqueos-games/jogo-sdk/modelos'

const perfil = perfilDoJogo(host)
prepararRenderizador({ THREE, renderer, perfil })
acenderAmbiente({ THREE, renderer, scene, RoomEnvironment })
const modelos = criarCarregador({ GLTFLoader, MeshoptDecoder, base: '/games/farol/', perfil })
const { cena } = await modelos.modelo({
  baixo: 'modelos/carro.glb',
  alto: 'modelos/alto/carro.glb',
})
```

For the whole scenery at once, `criarCenario` gathers models, PBR textures (`cor`, `normal` and `arm` in `texturas/<id>/`, as the importer writes them) and the HDR sky. Whatever does not arrive stays in `faltaram` and the game keeps its previous drawing:

```js
const cenario = criarCenario({ THREE, GLTFLoader, MeshoptDecoder, RGBELoader, base, perfil })
await cenario.carregar({ modelos: { banco: 'modelos/banco.gltf' }, texturas: ['piso'], ceu })
cenario.vestir(chao.material, 'piso', 6, 4) // repetição própria, sem vazar para outro material
cena.add(cenario.modelo('banco', 0.75)) // 75 cm de altura, pé no chão, centrado
cenario.aplicarCeu(renderer, cena, { fundo: true })
```

What only the desktop loads lives in an `alto/` folder, outside the 30 MB of the low profile. `jogo olho antes` and `jogo olho depois` photograph the same script on desktop, phone and TV and measure the frame; the game installs `playwright` 1.60.0.

## 7. Graphics and the settings panel

Since 0.4.0: qualities Baixo, Médio, Alto and Ultra, each effect switchable on its own (GTAO, bloom, camera motion blur, antialiasing, vignette), FOV, the choice kept in the host's `armazenamento`, and the post-processing chain over the game's own three ([`src/grafico.js`](../src/grafico.js), [`src/painel.js`](../src/painel.js)).

```js
import {
  configuracaoPadrao,
  carregarConfiguracao,
  salvarConfiguracao,
  criarPosProcesso,
} from '@roqueos-games/jogo-sdk/grafico'
import { abrirPainel } from '@roqueos-games/jogo-sdk/painel'

let cfg = carregarConfiguracao(
  host.armazenamento,
  configuracaoPadrao({ modoLeve, toque }, { fov: 50 }),
)
const pos = criarPosProcesso({ THREE, renderer, scene, camera, cfg, modulos }) // passes do three do jogo
abrirPainel({
  raiz,
  idioma,
  cfg,
  aoMudarGrafico: (c) => {
    pos.aplicar(c)
    salvarConfiguracao(host.armazenamento, c)
  },
})
```

## 8. Sound and the entry screen

Since 0.5.0, the bar the Sinuca set for every game: recorded sound in high definition from the first play, in space, and an entry screen that measures the real load ([`src/som.js`](../src/som.js), [`src/carga.js`](../src/carga.js), [`src/pacote.js`](../src/pacote.js)).

```js
import { criarAudio } from '@roqueos-games/jogo-sdk/som'
import { criarCarga } from '@roqueos-games/jogo-sdk/carga'
import { carregarPacote } from '@roqueos-games/jogo-sdk/pacote'

const audio = criarAudio(host.audio, {
  pacote: () => carregarPacote(`${BASE}sons.pak`, CHAVE), // gravações cifradas
  espaco: { refDistance: 1.2, rolloffFactor: 1.1, maxDistance: 40 }, // na unidade da cena
})
const carga = criarCarga({ manager: THREE.DefaultLoadingManager })
carga.etapa('mesa', mesaPronta)
carga.etapa('sons', audio.preparar()) // a primeira jogada já sai gravada
carga.aoMudar(({ progresso, etapa }) => desenharEntrada(progresso, etapa))

audio.tocar(audio.variacao('peca', 6), { pos: { x, y, z }, taxa: audio.tom() }) || audio.blip(360)
audio.laco('fogo.mp3', true, { lugares: [{ x: 0, y: 8, z: -40 }] }) // ambiente em laço, no espaço
audio.ouvir({ pos, frente, cima }) // a câmera, a cada quadro

const motor = audio.voz('motor.wav') // voz contínua que o jogo dirige a cada quadro
motor.definir({ taxa: 0.7 + rotacao * 0.9, ganho: 0.8 }) // desliza, sem estalo
motor.parar() // fade e solta os nós
```

Each hit leaves the audio graph when it ends (the HRTF panner is the most expensive node). Without a pack or without a context, `tocar` returns `false` and the game plays the synthesis fallback (`blip`).

## 9. The host side

A host is an object with `versaoDoContrato: 1` and the capabilities in the shapes of `CAPACIDADES`. Before shipping, check it the way `mount` will:

```js
import { verificarHost } from '@roqueos-games/jogo-sdk'

const { ok, problemas } = verificarHost(host, { exigidas: ['sala'] })
```

So that the RoqueOS host refuses exactly what the test hosts refuse, the rules are exported: `@roqueos-games/jogo-sdk/sala-ao-vivo` (`segmentosDoCaminho`, `conferirValor`, `conferirAtualizacao`, `normalizarCodigoDaSala`, `MARCADOR_DA_HORA`) and `@roqueos-games/jogo-sdk/presenca` (`conferirMapa`, `conferirPose`, `conferirAparencia`, `POSES_POR_SEGUNDO`). The names in the room (`anfitriao`, `situacao`) are the SDK's; translating them to the database fields is the RoqueOS host's work ([`src/contrato.js`](../src/contrato.js)).

## 10. CI: `jogo check --json`

```bash
node node_modules/@roqueos-games/jogo-sdk/bin/jogo.mjs check --json
```

It prints one line of JSON, `{ "ok": boolean, "pasta": "<absolute path>", "secoes": [{ "secao": "<name>", "problemas": ["..."] }] }`, and exits 1 when `ok` is `false` ([`bin/jogo.mjs`](../bin/jogo.mjs)). The `bin` entry in [`package.json`](../package.json) also exposes it as `jogo` inside the game, so `yarn jogo check` works there.

## 11. Strict loading and complete scenes (0.7.1 to 0.7.4)

### Optional strict loading (0.7.1)

The default mode keeps the earlier policy: a step finishes even when it fails, and the ceiling lets the player in. For scenes that may only appear complete, use `estrita: true` and close the registration explicitly with `selar()`:

```js
const carga = criarCarga({ estrita: true, manager: THREE.DefaultLoadingManager, teto: 30000 })
const cenarioPronto = montarCenarioCompleto().then((r) => {
  if (r.faltaram.length) throw new Error('cenário incompleto')
})
carga.etapa('cenario', cenarioPronto)
carga.etapa('quadro', cenarioPronto.then(prepararPrimeiroQuadroCompleto))
// Waits for the preparation; an audio failure is still tolerated. Does not make the models optional.
carga.etapa('sons', audio.preparar(), { opcional: true, aguardar: true })
carga.aoMudar(({ progresso, etapa, erro }) => desenharEntrada(progresso, etapa, erro?.codigo))
carga.selar()
try {
  await carga.pronto
  revelarCena()
} catch (erro) {
  mostrarFalhaComNovaTentativa(erro.codigo)
}
// On unmount, even while the entry screen is still waiting:
// carga.liberar()
```

`montarCenarioCompleto`, `prepararPrimeiroQuadroCompleto` and the UI functions belong to the producer, not to this SDK. Strict loading waits for the promises; it does not inspect meshes, compile shaders or validate images. The producer rejects the step when a required resource is missing, including when a loader returns `{ faltaram }`, false or null instead of throwing. A fulfilled promise, even without a value, means the producer confirmed success. The stage stays covered until the first complete frame; this helper alone does not change how the game draws.

- Register each name once, before sealing. Names are ASCII logical labels of 1 to 32 characters (`mesa`, `mapas_pbr`, `primeiro-quadro`), starting with a letter, then letters, digits, `_` or `-`. Never pass a URL, path or credential as a name. An invalid label is refused without echoing the input.
- `selar()` blocks any later registration, optional ones included. Every required step must fulfil its promise; there is no early success from a fast first step. Forgetting to seal ends in the ceiling error. Sealing with no required steps explicitly confirms there is nothing needed; pending optional steps without `aguardar` do not block that success.
- Optional steps without `aguardar` do not block, do not count toward the percentage and may fail later. Their rejections are consumed; the producer watches the original promise if it wants to diagnose or offer another UI. Visible assets the scene needs cannot be classed as optional.
- Since 0.7.4, `{ opcional: true, aguardar: true }` waits for settlement: resolving (false included) or rejecting both finish that step. It counts toward progress and the current step, and blocks `pronto` until the preparation ends. It does not require recordings to be available, a gesture unlock or audible sound. The existing global ceiling succeeds when the registration is sealed and every required step succeeded, even with awaited optional steps still pending. If a required step is missing, the same ceiling rejects with `tempo-esgotado` and the names of the required steps; forgetting to seal is still an error. No per-step deadline is created. The options must be boolean `true`; `aguardar` without `opcional` does not turn a required failure into a tolerated one. Without the new opt-in, the earlier contracts stay.
- `pronto` keeps a single decision: it resolves with no value on success and rejects on failure. An internal reaction avoids an unobserved global rejection, but `await carga.pronto` still rejects. The helper never turns a failure into success. A retry creates a new load; it does not reuse the old one. Releasing does not abort the producer's downloads: the producer cancels or discards its own tasks.
- `fechada()` means a terminal state, failure and cancellation included. Use `sucesso()` and `erro()` or await `pronto` to decide when to reveal. The `aoMudar` state keeps `progresso`, `etapa`, `fechada` and adds `sucesso`, `erro`, `selada`. Progress is monotonic and stays below 1 until real success; the LoadingManager does not finish steps on its own.
- Errors carry a generic message, `.codigo` and `.etapas` (logical names), with no original cause or URL. Codes: `etapa-falhou`, `tempo-esgotado`, `cancelada`, `registro-fechado`, `etapa-invalida`, `etapa-duplicada`. An invalid or duplicate step, or one registered after sealing, throws at the call and fails a load that is still pending; a load already terminal keeps its original decision.
- `liberar()` cancels a pending load, rejects `pronto` with `cancelada`, restores callbacks, clears the timer and listeners, without notifying a UI that is already unmounted. Late resolutions are ignored.

### Models with complete dependencies (0.7.2)

GLTFLoader can fulfil `loadAsync` even when an internal texture fails. The optional mode `criarCenario({ THREE, GLTFLoader, ..., estrito: true })` catches that error with a private LoadingManager per model and records the id in `faltaram`. The producer must reject its step when `faltaram.length` is not zero; the scene does not switch to an error UI by itself.

Whoever uses `criarCarregador` directly also passes `LoadingManager: THREE.LoadingManager` and `estrito: true`. `modelo`/`preparar` reject with `codigo: 'MODELO_INCOMPLETO'`, with no URL or original cause in the error. The failure is dropped from the cache so a retry is possible; concurrent models do not share the error signal. An external manager can still resolve URLs; strict mode does not change its callbacks or those of the DefaultLoadingManager. Global file progress is not promised by this private manager, and the model's task stays the source of completion.

Without `estrito: true`, the earlier policy stays. This check confirms the result of the loader and its dependencies; the game still checks the expected content and prepares the first complete frame before revealing the canvas. It does not prove pixels, performance or a physical GPU.

### Abandoning a scene before using it (0.7.3)

`criarCenario` offers an optional, synchronous and idempotent `liberar()` to abandon an invalid or cancelled load **before handing its resources to the game**. It releases the geometry, materials, maps and HDR already received, deduplicating shared resources, clears tables and cache, and also disposes late arrivals. It does not abort network requests. A `carregar` call still pending rejects with `codigo: 'CENARIO_ENCERRADO'` when it finishes; its arrivals do not repopulate the scene.

```js
const cenario = criarCenario({ THREE, GLTFLoader, RGBELoader, base, perfil, estrito: true })
try {
  const { faltaram } = await cenario.carregar(fontes)
  if (!vivo || faltaram.length) throw new Error('Cenário indisponível.')
} catch (erro) {
  cenario.liberar() // before modelo/vestir/aplicarCeu hand the resources over
  throw erro
}
// Only now hand the resources to the game's valid scene.
```

After `liberar`, `carregar` rejects without downloading; `modelo`, `vestir` and `aplicarCeu` throw the same safe error. `tem` returns false, `ceu` becomes null and `faltaram` empty. To retry, create another scene. Without calling this method, the `faltaram` policy and the host contract stay the same; there is no automatic abandon on failure and `criarCarregador.esquecer()` keeps its earlier behaviour.

**Who owns the resources:** model clones share geometry, materials and maps with the originals. After adding those clones to the scene, dressing materials or applying the HDR, the game must coordinate disposal across every owner. Do not call `cenario.liberar()` after a successful handover, and do not treat it as a generic scene destroy: textures cloned by `vestir` and the PMREM environment created by `aplicarCeu` pass to the game and need their own disposal.

## 12. Public world with combat: `mundo` (0.8.0 and 0.9.0)

`host.mundo` is optional and separate from `presenca` and `salaAoVivo`, which keep their earlier shapes. It does not create private rooms: the server keeps the same monsters, bosses and schedules for everyone in the region. The game calls `configurar(ficha)` before `entrar({mapa,pose,aparencia})`; entering only completes after the first authoritative snapshot. `acao(intent)` sends an intent, with no damage, HP or UID computed by the client; the host assigns the monotonic cursor and authenticates. `observarEstado(fn)` delivers `{v:1,mapa,revisao,tempo,mobs,eu,eventos,recompensas}` or an explicit error. Times are epoch ms; `eu.prog` already includes granted XP. The client applies each grant once, saves its id with the progress and only then calls `confirmarRecompensa(id)`. Dropping the connection does not authorise solo combat or gains as if they were online.

The sheet `{heroiId,classId,prog,equipment,pocoes?,condicoes?}` is at most 3800 bytes and holds only what the server needs to validate or import the hero and derive attributes. The pure functions in `@roqueos-games/jogo-sdk/mundo` check the transport shapes; they do not replace server-side validation of equipment, range, cooldown, resource and damage. The host authenticates first and sends the sheet in a second frame, keeping the credential out of the URL and out of the game. Local hosts do not announce an authoritative world they do not have; they may omit the capability. Older games and hosts that only implement presence stay valid under contract v1.

Since 0.9.0, the optional method `mundo.poseComControle(pose, {v:1,seq,epoca})` reconciles predicted walking with the server's `eu.movimento` cursor. The pose sequence is independent of `ultimaAcao`; the snapshot may confirm `seq:0` before the first send. `conferirControleDoMovimento(c, {snapshot:true})` validates that snapshot; when sending, the sequence must be positive. The epoch is opaque and belongs to the server. When it changes, the game drops in-flight moves and applies the canonical position. Without the method or the DTO, the game uses the earlier path. The required shape of `mundo` and the signature of `presenca.pose` do not change.

`condicoes` reports load and posture to apply the legacy weight and regeneration rules. The `pessoal {ficha,xp,pocoesDelta?,operacaoId}` actions keep the progression of the legacy services: the operation id is saved before sending and prevents a repeat after reconnecting. This explicitly keeps the earlier trust in personal progress; it does not certify prices, inventory or quests as an anti-fraud economy. HP, damage and combat rewards are not part of that update. Healing at the fountain is a separate intent, validated by proximity on the server, and no sheet update heals or resets cooldowns.

## 13. Session menu: `menu` (0.10.0)

Contract 1 accepts the optional `menu` capability. Only show an exit of your own if the host offers `host.menu`. Call `host.menu.inicio(true)` when the start menu with the exit appears and `host.menu.inicio(false)` when leaving it. After saving, the Exit button calls `host.menu.sair()`. The in-match back button stays the game's job. Older games get the host's exit.

The host creates one `criarMenuDeJogo({ alvo, sair, ativo, aoMudar })` per mount. Forward local events to `evento(nome)`, expose `menu` and `tela` on the host and call `encerrar()` on unmount. Use a target that also contains the menus and dialogs. Only request native fullscreen when the person chooses that action. Starting or restarting a match keeps the current mode. The host must fill the available area even if the request is refused.
