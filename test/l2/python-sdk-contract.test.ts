import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
import { createBotPool } from '../../src/index.js'
import { DaemonServer } from '../../src/daemon/server.js'
import { LoopbackMcServer } from '../helpers/loopback-server.js'

test('V13 L2: Zero-dep Python SDK connects bot, sends chat, reads UI/radar, and disconnects cleanly over live loopback DaemonServer (V2-G13)', async () => {
  const pool = createBotPool({ maxConcurrentWorkers: 1 })
  const server = new LoopbackMcServer({ version: '1.21.4' })
  const token = 'python-sdk-test-token-at-least-32-chars!!'
  const daemon = new DaemonServer({ host: '127.0.0.1', port: 0, authToken: token, pool })

  try {
    const mcPort = await server.start()
    server.server.on('playerJoin', (client) => {
      server.sendStandardSpawn(client, { chunkRadius: 0 })
    })
    const daemonPort = await daemon.start()

    const pyScript = `
import sys, json
sys.path.insert(0, ${JSON.stringify(path.resolve('sdk/python'))})
from mineflayer_lite_client import MineflayerLiteClient

client = MineflayerLiteClient("http://127.0.0.1:${daemonPort}", auth_token=${JSON.stringify(token)})
h = client.health()
b = client.connect_bot(host="127.0.0.1", port=${mcPort}, username="PyBot1", version="1.21.4", auth="offline", bot_id="py-bot-1")
bots = client.list_bots()
chat = client.send_chat("py-bot-1", "/say hello_from_python")
ui = client.get_ui("py-bot-1")
radar = client.get_radar("py-bot-1")
disc = client.disconnect_bot("py-bot-1")
print(json.dumps({"health": h, "connected": b["botId"], "count": len(bots), "chatOk": chat["ok"], "hasUi": "sidebar" in ui, "radarList": isinstance(radar, list), "disc": disc["ok"]}))
`

    const { stdout } = await execFileAsync('python', ['-c', pyScript], { encoding: 'utf8', timeout: 15_000 })
    const result = JSON.parse(stdout.trim()) as {
      health: { ok: boolean }
      connected: string
      count: number
      chatOk: boolean
      hasUi: boolean
      radarList: boolean
      disc: boolean
    }
    assert.equal(result.health.ok, true)
    assert.equal(result.connected, 'py-bot-1')
    assert.equal(result.count, 1)
    assert.equal(result.chatOk, true)
    assert.equal(result.hasUi, true)
    assert.equal(result.radarList, true)
    assert.equal(result.disc, true)
    assert.ok(server.getServerbound('chat_command').length >= 1)
  } finally {
    await daemon.close()
    await pool.close()
    await server.close()
  }
})
