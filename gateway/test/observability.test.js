// test/observability.test.js
// 44 uji otomatis untuk logger, context/request ID, metrics, hook resilience, monitor, dan gateway sungguhan.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import http from 'node:http'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { getContext, propagationHeaders, requestContext } from '../context.js'
import { createLogger, sanitize } from '../logger.js'
import { createRegistry, quantile, routeLabel } from '../metrics.js'
import { createBreaker, retry } from '../resilience.js'
import { evaluate, limits, windowOf } from '../tools/monitor.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const GATEWAY_DIR = path.resolve(__dirname, '..')

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function createMemoryLogger(base = {}, options = {}) {
  const lines = []
  const logger = createLogger(base, {
    level: 'debug',
    write: (line) => lines.push(line),
    ...options,
  })
  return { logger, lines, entries: () => lines.map((line) => JSON.parse(line)) }
}

function parseMetrics(text) {
  const samples = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const match = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{([^}]*)\})?\s+([+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)$/.exec(line)
    if (!match) continue
    const [, name, labelStr = '', valueStr] = match
    const labels = {}
    if (labelStr) {
      for (const pair of labelStr.matchAll(/([a-zA-Z_][a-zA-Z0-9_]*)="((?:\\.|[^"\\])*)"/g)) {
        labels[pair[1]] = pair[2].replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\\\/g, '\\')
      }
    }
    samples.push({ name, labels, value: Number(valueStr) })
  }
  return { samples }
}

function mockRes() {
  const headers = {}
  return {
    headers,
    set(name, value) {
      headers[name.toLowerCase()] = value
      return this
    },
  }
}

function mockReq(headerMap = {}) {
  const normalized = Object.fromEntries(Object.entries(headerMap).map(([k, v]) => [k.toLowerCase(), v]))
  return {
    id: undefined,
    get(name) {
      return normalized[name.toLowerCase()]
    },
  }
}

function runMiddleware(req, res, fn) {
  return new Promise((resolve, reject) => {
    requestContext(req, res, () => {
      Promise.resolve(fn()).then(resolve, reject)
    })
  })
}

const BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5]

function statsOf(durations, serverErrors = 0) {
  const counts = new Array(BUCKETS.length + 1).fill(0)
  for (const d of durations) {
    const idx = BUCKETS.findIndex((limit) => d <= limit)
    counts[idx === -1 ? BUCKETS.length : idx]++
  }
  let running = 0
  const buckets = [...BUCKETS, Infinity].map((limit, i) => ({
    le: limit === Infinity ? '+Inf' : limit,
    count: (running += counts[i]),
  }))
  return {
    uptimeSeconds: 10,
    inflight: 0,
    requests: { total: durations.length, serverErrors },
    latency: { buckets },
  }
}

const slow = (count, seconds) => new Array(count).fill(seconds)

// ============================================================
// 1. logger (6 uji)
// ============================================================
describe('logger', () => {
  it('menulis satu baris JSON dengan time, level, msg, dan field tetap', () => {
    const { logger, lines, entries } = createMemoryLogger({ service: 'uji' })
    logger.info('halo', { status: 200 })

    assert.equal(lines.length, 1)
    assert.ok(!lines[0].includes('\n'))
    const entry = entries()[0]
    assert.ok(typeof entry.time === 'string')
    assert.equal(entry.level, 'info')
    assert.equal(entry.msg, 'halo')
    assert.equal(entry.service, 'uji')
    assert.equal(entry.status, 200)
  })

  it('tidak menulis level di bawah batas LOG_LEVEL', () => {
    const { logger, entries } = createMemoryLogger({ service: 'uji' }, { level: 'warn' })
    logger.debug('detail')
    logger.info('normal')
    logger.warn('hati-hati')
    logger.error('gagal')

    assert.deepEqual(
      entries().map((e) => e.level),
      ['warn', 'error'],
    )
  })

  it('menyembunyikan nilai field rahasia di tingkat pertama', () => {
    const cleaned = sanitize({
      userId: 1,
      password: 'rahasia',
      Authorization: 'Bearer abc',
      accessToken: 'tok',
      jwtSecret: 'sec',
      cookie: 'sid=1',
      api_key: 'key',
    })

    assert.equal(cleaned.userId, 1)
    assert.equal(cleaned.password, '[disembunyikan]')
    assert.equal(cleaned.Authorization, '[disembunyikan]')
    assert.equal(cleaned.accessToken, '[disembunyikan]')
    assert.equal(cleaned.jwtSecret, '[disembunyikan]')
    assert.equal(cleaned.cookie, '[disembunyikan]')
    assert.equal(cleaned.api_key, '[disembunyikan]')
  })

  it('mengubah objek Error menjadi { name, message, code }', () => {
    const err = new Error('koneksi putus')
    err.code = 'ECONNRESET'
    const { logger, entries } = createMemoryLogger()
    logger.error('gagal', { error: err })

    assert.deepEqual(entries()[0].error, {
      name: 'Error',
      message: 'koneksi putus',
      code: 'ECONNRESET',
    })
  })

  it('child logger mewarisi field tetap dan menambah field baru', () => {
    const { logger, entries } = createMemoryLogger({ service: 'gateway' })
    const child = logger.child({ module: 'proxy' })
    child.info('diteruskan', { upstream: 'product-service' })

    const entry = entries()[0]
    assert.equal(entry.service, 'gateway')
    assert.equal(entry.module, 'proxy')
    assert.equal(entry.upstream, 'product-service')
  })

  it('menyertakan requestId dari konteks aktif dan mengizinkan field pemanggil menimpa base', async () => {
    const { logger, entries } = createMemoryLogger({ service: 'gateway', tag: 'lama' })
    const req = mockReq({ 'x-request-id': 'uji-logger-123' })
    const res = mockRes()

    await runMiddleware(req, res, () => {
      logger.info('di dalam konteks', { tag: 'baru' })
    })

    const entry = entries()[0]
    assert.equal(entry.requestId, 'uji-logger-123')
    assert.equal(entry.tag, 'baru')
  })
})

// ============================================================
// 2. context dan request ID (5 uji)
// ============================================================
describe('context dan request ID', () => {
  it('menerima X-Request-Id yang valid dan mengembalikannya di response', async () => {
    const req = mockReq({ 'x-request-id': 'pesanan-gagal-0042' })
    const res = mockRes()

    await runMiddleware(req, res, () => {
      assert.equal(req.id, 'pesanan-gagal-0042')
      assert.equal(res.headers['x-request-id'], 'pesanan-gagal-0042')
      assert.equal(getContext().requestId, 'pesanan-gagal-0042')
    })
  })

  it('membuat UUID baru bila X-Request-Id tidak ada atau tidak valid', async () => {
    const badIds = [undefined, 'pendek', 'id\nbaris-baru', 'a'.repeat(65), 'ada spasi disini']
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    for (const incoming of badIds) {
      const req = mockReq(incoming === undefined ? {} : { 'x-request-id': incoming })
      const res = mockRes()
      await runMiddleware(req, res, () => {
        assert.match(req.id, uuidPattern)
        assert.equal(res.headers['x-request-id'], req.id)
      })
    }
  })

  it('propagationHeaders kosong di luar request dan terisi di dalam request', async () => {
    assert.deepEqual(propagationHeaders(), {})

    const req = mockReq({ 'x-request-id': 'uji-prop-0001' })
    const res = mockRes()
    await runMiddleware(req, res, () => {
      assert.deepEqual(propagationHeaders(), { 'X-Request-Id': 'uji-prop-0001' })
    })
  })

  it('ID tetap terbaca setelah await', async () => {
    const req = mockReq({ 'x-request-id': 'uji-await-0001' })
    const res = mockRes()

    await runMiddleware(req, res, async () => {
      await sleep(10)
      assert.equal(getContext().requestId, 'uji-await-0001')
      assert.deepEqual(propagationHeaders(), { 'X-Request-Id': 'uji-await-0001' })
    })
  })

  it('dua request yang berjalan bersamaan tidak saling tertukar', async () => {
    const seen = {}
    const task = (id, delay) =>
      runMiddleware(mockReq({ 'x-request-id': id }), mockRes(), async () => {
        await sleep(delay)
        seen[id] = getContext().requestId
      })

    await Promise.all([task('request-satu-111', 25), task('request-dua-2222', 5)])
    assert.equal(seen['request-satu-111'], 'request-satu-111')
    assert.equal(seen['request-dua-2222'], 'request-dua-2222')
  })
})

// ============================================================
// 3. metrics (7 uji)
// ============================================================
describe('metrics', () => {
  it('menghitung counter per label tanpa terpengaruh urutan penulisan label', () => {
    const reg = createRegistry()
    const c = reg.counter('req_total', 'Total request')
    c.inc({ method: 'GET', route: '/catalog' })
    c.inc({ route: '/catalog', method: 'GET' }, 2)
    c.inc({ method: 'POST', route: '/auth/login' })

    const entries = c.entries()
    assert.equal(entries.length, 2)
    assert.equal(entries.find((e) => e.labels.method === 'GET').value, 3)
    assert.equal(entries.find((e) => e.labels.method === 'POST').value, 1)
  })

  it('gauge mendukung inc, dec, set, dan fungsi collect dinamis', () => {
    const reg = createRegistry()
    const g = reg.gauge('inflight', 'Request berjalan')
    g.inc()
    g.inc(2)
    g.dec()
    assert.equal(g.entries()[0].value, 2)
    g.set(7)
    assert.equal(g.entries()[0].value, 7)

    let current = 1
    const dynamic = reg.gauge('breaker', 'Keadaan breaker', () => [{ labels: { upstream: 'p' }, value: current }])
    current = 2
    assert.deepEqual(dynamic.entries(), [{ labels: { upstream: 'p' }, value: 2 }])
  })

  it('histogram menyimpan bucket kumulatif, sum, count, dan +Inf', () => {
    const reg = createRegistry()
    const h = reg.histogram('dur_seconds', 'Durasi', [0.1, 0.5, 1])
    h.observe({ route: '/catalog' }, 0.05)
    h.observe({ route: '/catalog' }, 0.4)
    h.observe({ route: '/catalog' }, 2.0)

    const entry = h.entries()[0]
    assert.equal(entry.count, 3)
    assert.equal(Number(entry.sum.toFixed(6)), 2.45)
    assert.deepEqual(entry.buckets, [
      { le: 0.1, count: 1 },
      { le: 0.5, count: 2 },
      { le: 1, count: 2 },
      { le: Infinity, count: 3 },
    ])
  })

  it('melakukan escape pada nilai label yang memuat tanda kutip, backslash, dan baris baru', () => {
    const reg = createRegistry()
    const c = reg.counter('test_escape', 'Escape label')
    c.inc({ path: 'a"b\\c\nd' })

    const line = c.lines()[0]
    assert.equal(line, 'test_escape{path="a\\"b\\\\c\\nd"} 1')
  })

  it('routeLabel mengganti angka menjadi :id dan path tak dikenal menjadi other', () => {
    assert.equal(routeLabel('/products/1'), '/products/:id')
    assert.equal(routeLabel('/orders/42/pay'), '/orders/:id/pay')
    assert.equal(routeLabel('/catalog'), '/catalog')
    assert.equal(routeLabel('/tidak-dikenal/123'), 'other')
  })

  it('quantile cocok dengan interpolasi lurus Prometheus dan menangani kasus batas', () => {
    const buckets = [
      { le: 0.05, count: 60 },
      { le: 0.1, count: 85 },
      { le: 0.25, count: 95 },
      { le: 0.5, count: 98 },
      { le: 1, count: 99 },
      { le: 2.5, count: 100 },
      { le: Infinity, count: 100 },
    ]
    assert.equal(Number(quantile(0.95, buckets).toFixed(4)), 0.25)
    assert.equal(quantile(0.95, [{ le: 1, count: 0 }, { le: Infinity, count: 0 }]), null)
    // Jika persentil jatuh di +Inf, kembalikan batas terbesar sebelum +Inf.
    assert.equal(quantile(0.95, [{ le: 1, count: 1 }, { le: 5, count: 2 }, { le: Infinity, count: 10 }]), 5)
  })

  it('render menghasilkan format teks Prometheus lengkap dengan HELP dan TYPE', () => {
    const reg = createRegistry()
    reg.counter('http_total', 'Jumlah request').inc({ method: 'GET' }, 4)
    const text = reg.render()

    assert.ok(text.includes('# HELP http_total Jumlah request'))
    assert.ok(text.includes('# TYPE http_total counter'))
    assert.ok(text.includes('http_total{method="GET"} 4'))
    assert.ok(text.endsWith('\n'))
  })
})

// ============================================================
// 4. hook resilience (5 uji)
// ============================================================
describe('hook resilience', () => {
  it('onRetry dipanggil dengan attempt, delayMs, dan error sebelum menunggu', async () => {
    const events = []
    let calls = 0
    const err = new Error('sementara')
    const result = await retry(
      async () => {
        if (++calls < 3) throw err
        return 'ok'
      },
      {
        retries: 2,
        baseMs: 10,
        capMs: 100,
        random: () => 0.5,
        wait: async () => {},
        onRetry: (event) => events.push(event),
      },
    )

    assert.equal(result, 'ok')
    assert.deepEqual(events, [
      { attempt: 1, delayMs: 5, error: err },
      { attempt: 2, delayMs: 10, error: err },
    ])
  })

  it('onRetry tidak dipanggil jika langsung berhasil atau error tidak boleh diulang', async () => {
    const events = []
    await retry(async () => 'langsung', {
      retries: 2,
      baseMs: 10,
      capMs: 100,
      onRetry: (event) => events.push(event),
    })
    assert.equal(events.length, 0)

    await assert.rejects(() =>
      retry(
        async () => {
          throw new Error('fatal')
        },
        {
          retries: 2,
          baseMs: 10,
          capMs: 100,
          shouldRetry: () => false,
          onRetry: (event) => events.push(event),
        },
      ),
    )
    assert.equal(events.length, 0)
  })

  it('onStateChange melaporkan perpindahan closed -> open -> half-open -> closed', () => {
    let time = 0
    const transitions = []
    const breaker = createBreaker({
      name: 'product-service',
      failureThreshold: 2,
      resetMs: 1000,
      now: () => time,
      onStateChange: (event) => transitions.push(event),
    })

    breaker.recordFailure()
    breaker.recordFailure()
    time = 1000
    assert.equal(breaker.tryAcquire(), true)
    breaker.recordSuccess()

    assert.deepEqual(transitions, [
      { name: 'product-service', from: 'closed', to: 'open' },
      { name: 'product-service', from: 'open', to: 'half-open' },
      { name: 'product-service', from: 'half-open', to: 'closed' },
    ])
  })

  it('onStateChange tidak melapor untuk perpindahan yang tidak mengubah keadaan', () => {
    const transitions = []
    const breaker = createBreaker({
      name: 'review-service',
      failureThreshold: 3,
      onStateChange: (event) => transitions.push(event),
    })

    breaker.recordSuccess()
    breaker.recordSuccess()
    assert.equal(transitions.length, 0)
  })

  it('snapshot di dalam onStateChange sudah menunjukkan keadaan yang baru', () => {
    const seenStates = []
    const breaker = createBreaker({
      name: 'cart-service',
      failureThreshold: 1,
      onStateChange: ({ to }) => {
        seenStates.push({ to, snapshot: breaker.snapshot().state })
      },
    })

    breaker.recordFailure()
    assert.deepEqual(seenStates, [{ to: 'open', snapshot: 'open' }])
  })
})

// ============================================================
// 5. monitor (7 uji)
// ============================================================
describe('monitor', () => {
  it('tanpa pembacaan sebelumnya, windowOf memakai angka sejak gateway dinyalakan', () => {
    const current = statsOf(slow(20, 0.02), 2)
    const window = windowOf(null, current, 0)

    assert.equal(window.requests, 20)
    assert.equal(window.serverErrors, 2)
    assert.equal(window.perSecond, null)
    assert.equal(window.errorRate, 0.1)
    assert.ok(window.p95Ms !== null)
  })

  it('dengan pembacaan sebelumnya, hanya menghitung selisihnya', () => {
    const before = statsOf(slow(100, 0.03), 0)
    const after = statsOf([...slow(100, 0.03), ...slow(10, 0.8)], 4)
    const window = windowOf(before, after, 5)

    assert.equal(window.requests, 10)
    assert.equal(window.serverErrors, 4)
    assert.equal(window.perSecond, 2)
    assert.ok(window.p95Ms > 500, `p95 ${window.p95Ms}`)
  })

  it('mendeteksi restart gateway ketika counter mengecil', () => {
    const before = statsOf(slow(50, 0.02), 10)
    const after = statsOf(slow(5, 0.02), 1)
    const window = windowOf(before, after, 5)

    assert.equal(window.requests, 5)
    assert.equal(window.serverErrors, 1)
    assert.equal(window.perSecond, null)
  })

  it('evaluate tidak memberi peringatan ketika semua sehat', () => {
    const warnings = evaluate({
      gateway: { up: true, circuits: [{ name: 'product-service', state: 'closed' }] },
      services: [{ name: 'product-service', up: true }],
      window: { requests: 20, serverErrors: 0, errorRate: 0, p95Ms: 50 },
    })
    assert.deepEqual(warnings, [])
  })

  it('evaluate memberi peringatan tunggal ketika gateway tidak bisa dihubungi', () => {
    const warnings = evaluate({
      gateway: { up: false, circuits: [] },
      services: [{ name: 'product-service', up: false }],
      window: { requests: 0, serverErrors: 0, errorRate: 0, p95Ms: null },
    })
    assert.equal(warnings.length, 1)
    assert.match(warnings[0], /gateway/)
  })

  it('evaluate selalu memperingatkan service mati dan breaker tidak closed meski request sedikit', () => {
    const warnings = evaluate({
      gateway: { up: true, circuits: [{ name: 'review-service', state: 'open' }] },
      services: [{ name: 'review-service', up: false }],
      window: { requests: 1, serverErrors: 0, errorRate: 0, p95Ms: 20 },
    })
    assert.ok(warnings.some((w) => w.includes('review-service tidak menjawab /health')))
    assert.ok(warnings.some((w) => w.includes('circuit breaker review-service sedang open')))
  })

  it('evaluate menghormati minRequests untuk errorRate dan tetap memperingatkan p95 tinggi', () => {
    const fewRequests = evaluate({
      gateway: { up: true, circuits: [] },
      services: [],
      window: { requests: limits.minRequests - 1, errorRate: 0.5, p95Ms: 100 },
    })
    assert.deepEqual(fewRequests, [])

    const badWindow = evaluate({
      gateway: { up: true, circuits: [] },
      services: [],
      window: { requests: limits.minRequests, errorRate: 0.2, p95Ms: limits.p95Ms + 50 },
    })
    assert.ok(badWindow.some((w) => w.includes('5xx')))
    assert.ok(badWindow.some((w) => w.includes('p95')))
  })
})

// ============================================================
// 6. gateway sungguhan (14 uji)
// ============================================================
describe('gateway sungguhan', () => {
  const servers = {}
  const services = {}
  let gatewayProc
  let gatewayUrl
  let rawOutput = ''
  const logs = []
  const tokens = {}

  function createServiceStub(name, handler) {
    const state = {
      seen: [],
      mode: 'ok',
      failRemaining: 0,
      delayMs: 0,
      reset() {
        this.seen.length = 0
        this.mode = 'ok'
        this.failRemaining = 0
        this.delayMs = 0
      },
    }
    const server = http.createServer(async (req, res) => {
      state.seen.push({ url: req.url, requestId: req.headers['x-request-id'] })
      if (state.mode === 'fail') {
        res.writeHead(503, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ message: `${name} gagal` }))
      }
      if (state.mode === 'failFirst' && state.failRemaining > 0) {
        state.failRemaining--
        res.writeHead(503, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ message: `${name} gagal sementara` }))
      }
      if (state.mode === 'slow') {
        await sleep(state.delayMs)
        if (res.destroyed) return
      }
      handler(req, res)
    })
    return new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        resolve({ server, port: server.address().port, state })
      })
    })
  }

  function sendJson(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(body))
  }

  async function request(pathName, { method = 'GET', id, as, body } = {}) {
    const headers = {}
    if (id) headers['X-Request-Id'] = id
    if (as && tokens[as]) headers.Authorization = `Bearer ${tokens[as]}`
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await fetch(`${gatewayUrl}${pathName}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    const text = await res.text()
    let json = null
    try {
      json = JSON.parse(text)
    } catch {
      // response teks biasa (mis. /metrics)
    }
    return { status: res.status, headers: res.headers, text, json }
  }

  const get = (pathName, opts) => request(pathName, { ...opts, method: 'GET' })

  async function login(username, password = 'rahasia123') {
    const res = await request('/auth/login', { method: 'POST', body: { username, password } })
    return res.json?.data?.token
  }

  async function logsOf(id) {
    await sleep(60)
    return logs.filter((entry) => entry.requestId === id)
  }

  async function waitForGateway(timeoutMs = 5000) {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      if (logs.some((entry) => entry.msg?.startsWith('Gateway di '))) return
      await sleep(25)
    }
    throw new Error(`Gateway tidak siap tepat waktu. Output:\n${rawOutput}`)
  }

  async function getFreePort() {
    return new Promise((resolve) => {
      const srv = http.createServer()
      srv.listen(0, '127.0.0.1', () => {
        const port = srv.address().port
        srv.close(() => resolve(port))
      })
    })
  }

  before(async () => {
    const products = [
      { id: 1, name: 'Kopi', price: '45000.00', stock: 10 },
      { id: 2, name: 'Teh', price: '25000.00', stock: 5 },
    ]
    const productStub = await createServiceStub('product-service', (req, res) => {
      if (req.url === '/products') return sendJson(res, 200, { message: 'Berhasil', data: products })
      const m = /^\/products\/(\d+)$/.exec(req.url)
      if (m) {
        const item = products.find((p) => p.id === Number(m[1]))
        return item ? sendJson(res, 200, { message: 'Berhasil', data: item }) : sendJson(res, 404, { message: 'Tidak ada' })
      }
      sendJson(res, 404, { message: 'Tidak ada' })
    })
    const reviewStub = await createServiceStub('review-service', (req, res) => {
      if (req.url.startsWith('/reviews/product/')) {
        return sendJson(res, 200, {
          message: 'Berhasil',
          data: { summary: { average_rating: 4.5, total_reviews: 2 }, reviews: [] },
        })
      }
      sendJson(res, 404, { message: 'Tidak ada' })
    })
    const cartStub = await createServiceStub('cart-service', (_req, res) => sendJson(res, 200, { message: 'ok', data: [] }))
    const orderStub = await createServiceStub('order-service', (_req, res) => sendJson(res, 200, { message: 'ok', data: [] }))

    servers.product = productStub.server
    servers.review = reviewStub.server
    servers.cart = cartStub.server
    servers.order = orderStub.server
    services.product = productStub.state
    services.review = reviewStub.state
    services.cart = cartStub.state
    services.order = orderStub.state

    const port = await getFreePort()
    gatewayUrl = `http://127.0.0.1:${port}`

    gatewayProc = spawn(process.execPath, ['index.js'], {
      cwd: GATEWAY_DIR,
      env: {
        ...process.env,
        PORT: String(port),
        JWT_SECRET: 'rahasia-khusus-untuk-pengujian-saja-1234567890',
        PRODUCT_URL: `http://127.0.0.1:${productStub.port}`,
        REVIEW_URL: `http://127.0.0.1:${reviewStub.port}`,
        CART_URL: `http://127.0.0.1:${cartStub.port}`,
        ORDER_URL: `http://127.0.0.1:${orderStub.port}`,
        UPSTREAM_TIMEOUT_MS: '300',
        RETRY_BASE_MS: '20',
        RETRY_CAP_MS: '100',
        BREAKER_THRESHOLD: '3',
        BREAKER_RESET_MS: '600',
        LOG_LEVEL: 'debug',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    let buffer = ''
    gatewayProc.stdout.on('data', (chunk) => {
      const text = chunk.toString()
      rawOutput += text
      buffer += text
      const parts = buffer.split('\n')
      buffer = parts.pop()
      for (const line of parts) {
        if (!line.trim()) continue
        try {
          logs.push(JSON.parse(line))
        } catch {
          // abaikan baris non-JSON
        }
      }
    })
    gatewayProc.stderr.on('data', (chunk) => {
      rawOutput += chunk.toString()
    })

    await waitForGateway()
    tokens.budi = await login('budi')
    tokens.admin = await login('admin')
  })

  after(async () => {
    gatewayProc?.kill()
    await Promise.all(
      Object.values(servers).map(
        (srv) => new Promise((resolve) => (srv.closeAllConnections?.(), srv.close(resolve))),
      ),
    )
  })

  it('1. ID dari client dikembalikan, dicatat di log, dan sampai ke service lewat proxy', async () => {
    services.product.reset()
    const res = await get('/products/1', { id: 'uji-proxy-0001' })
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('x-request-id'), 'uji-proxy-0001')
    assert.deepEqual(services.product.seen, [{ url: '/products/1', requestId: 'uji-proxy-0001' }])

    const entries = await logsOf('uji-proxy-0001')
    const access = entries.find((entry) => entry.msg === 'request selesai')
    assert.equal(access.path, '/products/1')
    assert.equal(access.status, 200)
    assert.equal(access.service, 'gateway')
    assert.equal(typeof access.ms, 'number')
  })

  it('2. tanpa ID dari client, gateway membuat UUID dan meneruskannya ke service', async () => {
    services.product.reset()
    const res = await get('/products/2')
    const id = res.headers.get('x-request-id')
    assert.match(id, /^[0-9a-f-]{36}$/i)
    assert.equal(services.product.seen[0].requestId, id)
  })

  it('3. ID tidak valid dari client diganti UUID baru', async () => {
    services.product.reset()
    const res = await get('/products/1', { id: 'x' })
    const id = res.headers.get('x-request-id')
    assert.notEqual(id, 'x')
    assert.match(id, /^[0-9a-f-]{36}$/i)
    assert.equal(services.product.seen[0].requestId, id)
  })

  it('4. /catalog meneruskan ID yang sama ke product-service dan review-service', async () => {
    services.product.reset()
    services.review.reset()
    const res = await get('/catalog', { id: 'uji-catalog-001' })
    assert.equal(res.status, 200)
    assert.equal(res.json.meta.stale, false)
    assert.deepEqual(services.product.seen, [{ url: '/products', requestId: 'uji-catalog-001' }])
    assert.equal(services.review.seen.length, 2)
    assert.ok(services.review.seen.every((s) => s.requestId === 'uji-catalog-001'))
  })

  it('5. CORS mengekspose header X-Request-Id', async () => {
    const res = await request('/catalog', {
      method: 'GET',
      id: 'uji-cors-00001',
    })
    const exposed = res.headers.get('access-control-expose-headers') ?? ''
    assert.ok(exposed.toLowerCase().includes('x-request-id'))
  })

  it('6. log tidak memuat password maupun token', async () => {
    const wrong = await login('budi', 'password-yang-salah-123')
    assert.equal(wrong, undefined)
    const token = await login('budi')
    await get('/auth/me', { as: 'budi' })
    await sleep(60)

    assert.ok(logs.some((entry) => entry.msg === 'login gagal'))
    assert.ok(logs.some((entry) => entry.msg === 'login berhasil' && entry.userId === 1))
    assert.ok(!rawOutput.includes('rahasia123'))
    assert.ok(!rawOutput.includes('password-yang-salah-123'))
    assert.ok(!rawOutput.includes(token))
  })

  it('7. konteks request ID tetap terbawa setelah express.json() pada POST /auth/login', async () => {
    const res = await request('/auth/login', {
      method: 'POST',
      id: 'uji-login-ctx-1',
      body: { username: 'budi', password: 'salah' },
    })
    assert.equal(res.status, 401)
    const entries = await logsOf('uji-login-ctx-1')
    assert.ok(entries.some((entry) => entry.msg === 'login gagal'))
    assert.ok(entries.some((entry) => entry.msg === 'request selesai' && entry.status === 401))
  })

  it('8. /metrics dan /health/stats ditolak 401 tanpa token dan 403 untuk customer', async () => {
    assert.equal((await get('/metrics')).status, 401)
    assert.equal((await get('/metrics', { as: 'budi' })).status, 403)
    assert.equal((await get('/health/stats')).status, 401)
    assert.equal((await get('/health/stats', { as: 'budi' })).status, 403)
  })

  it('9. path karangan tidak menambah deret baru di metrics', async () => {
    for (let i = 0; i < 25; i++) await get(`/acak-${i}-${Math.random()}`)
    await sleep(60)
    const parsed = parseMetrics((await get('/metrics', { as: 'admin' })).text)
    const routes = new Set(parsed.samples.filter((s) => s.labels.route).map((s) => s.labels.route))
    assert.ok(routes.has('other'))
    assert.ok([...routes].every((route) => !route.includes('acak')))
    const other = parsed.samples.find(
      (s) => s.name === 'gateway_http_requests_total' && s.labels.route === 'other' && s.labels.status === '404',
    )
    assert.ok(other.value >= 25)
  })

  it('10. retry pada kegagalan sementara tercatat di log dan metrics', async () => {
    services.product.reset()
    services.product.mode = 'failFirst'
    services.product.failRemaining = 2

    const res = await get('/catalog', { id: 'katalog-retry-1' })
    assert.equal(res.status, 200)

    const entries = await logsOf('katalog-retry-1')
    const retries = entries.filter((e) => e.msg === 'mengulang panggilan ke service')
    assert.equal(retries.length, 2)
    assert.equal(retries[0].attempt, 1)
    assert.equal(retries[1].attempt, 2)

    const parsed = parseMetrics((await get('/metrics', { as: 'admin' })).text)
    const retryMetric = parsed.samples.find(
      (s) => s.name === 'gateway_upstream_retries_total' && s.labels.upstream === 'product-service',
    )
    assert.ok(retryMetric.value >= 2)
  })

  it('11. fallback katalog tanpa rating tercatat di log meski status 200', async () => {
    services.product.reset()
    services.review.reset()
    services.review.mode = 'slow'
    services.review.delayMs = 500

    const res = await get('/catalog', { id: 'katalog-lambat-1' })
    assert.equal(res.status, 200)
    assert.deepEqual(res.json.meta.degraded, ['review-service'])

    const entries = await logsOf('katalog-lambat-1')
    assert.ok(entries.some((e) => e.msg === 'katalog dikirim tanpa rating'))
  })

  it('12. perpindahan circuit breaker ke open dan penolakan tercatat di log dan metrics', async () => {
    services.review.reset()
    services.review.mode = 'fail'
    await get('/catalog', { id: 'katalog-open-01' })
    await sleep(60)

    assert.ok(
      logs.some((e) => e.msg === 'circuit breaker berpindah keadaan' && e.upstream === 'review-service' && e.to === 'open'),
    )
    const parsed = parseMetrics((await get('/metrics', { as: 'admin' })).text)
    const state = parsed.samples.find(
      (s) => s.name === 'gateway_breaker_state' && s.labels.upstream === 'review-service',
    )
    assert.equal(state.value, 2)

    // Pulihkan review-service agar state breaker tidak mengganggu uji lain
    services.review.reset()
  })

  it('13. /metrics menghasilkan format Prometheus valid untuk admin dengan histogram kumulatif', async () => {
    const res = await get('/metrics', { as: 'admin' })
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type') ?? '', /^text\/plain/)

    const parsed = parseMetrics(res.text)
    const inf = parsed.samples.find(
      (s) => s.name === 'gateway_http_request_duration_seconds_bucket' && s.labels.route === '/catalog' && s.labels.le === '+Inf',
    )
    const count = parsed.samples.find(
      (s) => s.name === 'gateway_http_request_duration_seconds_count' && s.labels.route === '/catalog',
    )
    assert.ok(inf && count)
    assert.equal(inf.value, count.value)
  })

  it('14. /health/stats mengembalikan JSON valid dan akses endpoint internal tidak ikut dihitung', async () => {
    const first = await get('/health/stats', { as: 'admin' })
    assert.equal(first.status, 200)
    const totalBefore = first.json.data.requests.total

    await get('/metrics', { as: 'admin' })
    await get('/health/circuits', { as: 'admin' })
    await get('/health/stats', { as: 'admin' })
    await sleep(40)

    const second = await get('/health/stats', { as: 'admin' })
    assert.equal(second.json.data.requests.total, totalBefore)
    assert.ok(Array.isArray(second.json.data.latency.buckets))
    assert.ok(Array.isArray(second.json.data.routes))
    assert.ok(Array.isArray(second.json.data.upstreams))
  })
})
