// Um jogo de verdade em miniatura: desenha um degradê e um texto num canvas.
// O teste troca este arquivo pelos mutantes (lança no mount, não monta, erro no console).
const raiz = document.getElementById('jogo')
const tela = document.createElement('canvas')
tela.width = 320
tela.height = 200
tela.style.width = '100%'
tela.style.height = '100%'
const ctx = tela.getContext('2d')
const g = ctx.createLinearGradient(0, 0, 320, 200)
g.addColorStop(0, '#f6c90e')
g.addColorStop(1, '#1d4ed8')
ctx.fillStyle = g
ctx.fillRect(0, 0, 320, 200)
ctx.fillStyle = '#fff'
ctx.font = '32px sans-serif'
ctx.fillText(window.__ROS_E2E__ ? 'e2e' : 'jogo', 120, 110)
raiz.append(tela)
