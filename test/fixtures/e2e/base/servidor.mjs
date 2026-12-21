// Servidor estático mínimo no lugar do vite: `yarn dev --port P --strictPort --host H`.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const arg = (n) => process.argv[process.argv.indexOf(n) + 1]
const raiz = process.cwd()
const tipos = { '.html': 'text/html', '.js': 'text/javascript' }
createServer(async (req, res) => {
  const caminho = new URL(req.url, 'http://x').pathname
  const arquivo = join(raiz, caminho === '/' ? 'index.html' : caminho)
  try {
    const corpo = await readFile(arquivo)
    res.writeHead(200, {
      'content-type': tipos[arquivo.slice(arquivo.lastIndexOf('.'))] ?? 'text/plain',
    })
    res.end(corpo)
  } catch {
    res.writeHead(404)
    res.end()
  }
}).listen(Number(arg('--port')), arg('--host'))
