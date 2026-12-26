const canvas = document.getElementById('minimapCanvas')
const ctx = canvas.getContext('2d')
const tokenInput = document.getElementById('tokenInput')
const connectBtn = document.getElementById('connectBtn')
const flightSelect = document.getElementById('flightSelect')
const playReplayBtn = document.getElementById('playReplayBtn')
const speedSelect = document.getElementById('speedSelect')
const replayScrubber = document.getElementById('replayScrubber')
const scrubberLabel = document.getElementById('scrubberLabel')
const botCountEl = document.getElementById('botCount')
const botListEl = document.getElementById('botList')
const eventLogEl = document.getElementById('eventLog')

let bots = []
let ws = null
let activeReplay = null
let replayIndex = 0
let replayTimer = null
const logs = []

function authHeaders() {
  const t = tokenInput.value.trim()
  return t ? { Authorization: `Bearer ${t}` } : {}
}

function appendLog(line) {
  logs.push(`[${new Date().toISOString().slice(11, 19)}] ${line}`)
  if (logs.length > 200) logs.shift()
  eventLogEl.textContent = logs.join('\n')
  eventLogEl.scrollTop = eventLogEl.scrollHeight
}

function drawMinimap() {
  const w = canvas.width
  const h = canvas.height
  ctx.fillStyle = '#0a0e13'
  ctx.fillRect(0, 0, w, h)

  // Draw chunk grid (16x16 blocks = 32px)
  ctx.strokeStyle = '#19222e'
  ctx.lineWidth = 1
  for (let x = 0; x < w; x += 32) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, h)
    ctx.stroke()
  }
  for (let y = 0; y < h; y += 32) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }

  const cx = w / 2
  const cy = h / 2
  for (const b of bots) {
    const px = cx + ((b.pose?.x ?? 0) * 2)
    const pz = cy + ((b.pose?.z ?? 0) * 2)
    ctx.fillStyle = b.quarantined ? '#f85149' : b.state === 'ACTIVE_TIER2' ? '#d29922' : '#3fb950'
    ctx.beginPath()
    ctx.arc(px, pz, 6, 0, Math.PI * 2)
    ctx.fill()

    // Facing indicator cone
    const yawRad = ((b.pose?.yaw ?? 0) * Math.PI) / 180
    ctx.strokeStyle = '#e6edf3'
    ctx.beginPath()
    ctx.moveTo(px, pz)
    ctx.lineTo(px - Math.sin(yawRad) * 14, pz + Math.cos(yawRad) * 14)
    ctx.stroke()

    ctx.fillStyle = '#e6edf3'
    ctx.font = '11px monospace'
    ctx.fillText(b.botId, px + 8, pz + 4)
  }
}

function renderBotList() {
  botCountEl.textContent = String(bots.length)
  botListEl.innerHTML = ''
  for (const b of bots) {
    const li = document.createElement('li')
    const tier = b.state === 'ACTIVE_TIER2' ? 'T2' : 'T1'
    li.textContent = `${b.botId} [${tier}] ${b.version} ${b.state}${b.quarantined ? ' [QUARANTINE]' : ''}`
    botListEl.appendChild(li)
  }
  drawMinimap()
}

async function refreshLive() {
  try {
    const res = await fetch('/api/v1/bots', { headers: authHeaders() })
    if (res.ok) {
      bots = await res.json()
      renderBotList()
    }
    const fRes = await fetch('/api/v1/flights', { headers: authHeaders() })
    if (fRes.ok) {
      const files = await fRes.json()
      const current = flightSelect.value
      flightSelect.innerHTML = '<option value="">Load .mflite replay...</option>'
      for (const f of files) {
        const opt = document.createElement('option')
        opt.value = f
        opt.textContent = f
        flightSelect.appendChild(opt)
      }
      if (current) flightSelect.value = current
    }
  } catch (err) {
    appendLog(`Poll error: ${err.message}`)
  }
}

function connectWs() {
  if (ws) ws.close()
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const tok = tokenInput.value.trim()
  const url = `${proto}//${location.host}/ws${tok ? `?token=${encodeURIComponent(tok)}` : ''}`
  ws = new WebSocket(url)
  ws.onopen = () => {
    appendLog('Connected to /ws live event hub')
    ws.send(JSON.stringify({ type: 'subscribe', topics: ['bot.state', 'bot.chat', 'bot.radar', 'bot.pose'] }))
  }
  ws.onmessage = (ev) => {
    appendLog(ev.data)
    void refreshLive()
  }
  ws.onclose = () => appendLog('WebSocket closed')
}

async function loadReplay(filename) {
  if (!filename) {
    activeReplay = null
    scrubberLabel.textContent = 'Live Mode'
    return
  }
  const res = await fetch(`/api/v1/flights/${encodeURIComponent(filename)}`, { headers: authHeaders() })
  if (!res.ok) {
    appendLog(`Failed to load replay ${filename}: HTTP ${res.status}`)
    return
  }
  activeReplay = await res.json()
  replayIndex = 0
  replayScrubber.max = String(Math.max(0, activeReplay.entries.length - 1))
  replayScrubber.value = '0'
  scrubberLabel.textContent = `Replay ${activeReplay.botId}: 0/${activeReplay.entries.length}`
  appendLog(`Loaded .mflite replay '${filename}' (${activeReplay.entries.length} entries)`)
}

function renderReplayFrame(idx) {
  if (!activeReplay || activeReplay.entries.length === 0) return
  replayIndex = Math.max(0, Math.min(activeReplay.entries.length - 1, idx))
  replayScrubber.value = String(replayIndex)
  const entry = activeReplay.entries[replayIndex]
  scrubberLabel.textContent = `Replay ${activeReplay.botId}: ${replayIndex + 1}/${activeReplay.entries.length} (${entry.dir}:${entry.name})`
  appendLog(`REPLAY #${entry.seq} ${entry.dir} ${entry.name}`)
}

connectBtn.addEventListener('click', () => {
  connectWs()
  void refreshLive()
})
flightSelect.addEventListener('change', () => void loadReplay(flightSelect.value))
replayScrubber.addEventListener('input', () => renderReplayFrame(Number(replayScrubber.value)))
playReplayBtn.addEventListener('click', () => {
  if (replayTimer) {
    clearInterval(replayTimer)
    replayTimer = null
    playReplayBtn.textContent = 'Play'
    return
  }
  if (!activeReplay) return
  const speed = Number(speedSelect.value) || 1
  const intervalMs = Math.max(5, Math.floor(200 / speed))
  playReplayBtn.textContent = 'Pause'
  replayTimer = setInterval(() => {
    if (!activeReplay || replayIndex >= activeReplay.entries.length - 1) {
      clearInterval(replayTimer)
      replayTimer = null
      playReplayBtn.textContent = 'Play'
      return
    }
    renderReplayFrame(replayIndex + 1)
  }, intervalMs)
})

drawMinimap()
void refreshLive()
