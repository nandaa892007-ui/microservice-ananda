// gateway/proxy.js
import { Router } from 'express'
import { createProxyMiddleware } from 'http-proxy-middleware'
import { config } from './config.js'
import { CircuitOpenError, UpstreamError, sendFailure } from './failures.js'
import { upstreams } from './upstream.js'
import { log } from './logger.js'
import { metrics } from './metrics.js'

export function serviceProxy({ path, service, forwardIdentity }) {
  const { name, url } = config.services[service]
  const { breaker } = upstreams[service]

  function settle(req, ok) {
    if (req.circuitSettled) return
    req.circuitSettled = true
    metrics.upstreamCalls.inc({ upstream: name, outcome: ok ? 'ok' : 'error' })
    metrics.upstreamDuration.observe({ upstream: name }, (Date.now() - req.startedAt) / 1000)
    if (ok) breaker.recordSuccess()
    else breaker.recordFailure()
  }

  function guard(req, res, next) {
    if (!breaker.tryAcquire()) {
      log.warn('request ditolak circuit breaker', { upstream: name, retryAfterMs: breaker.snapshot().retryAfterMs })
      metrics.upstreamCalls.inc({ upstream: name, outcome: 'rejected' })
      return sendFailure(res, new CircuitOpenError(name, breaker.snapshot().retryAfterMs))
    }
    res.on('close', () => {
      if (!req.circuitSettled) breaker.release()
    })
    next()
  }

  const proxy = createProxyMiddleware({
    target: url,
    changeOrigin: true,
    pathFilter: path,
    proxyTimeout: config.proxyTimeoutMs,
    on: {
      proxyReq: forwardIdentity,
      proxyRes: (proxyRes, req) => settle(req, proxyRes.statusCode < 500),
      error: (error, req, res) => {
        const waited = Date.now() - req.startedAt
        const timeout =
          error.code === 'ETIMEDOUT' ||
          (error.code === 'ECONNRESET' && waited >= config.proxyTimeoutMs - 50)
        const failure = new UpstreamError(`${name} ${error.code ?? error.message}`, {
          service: name,
          code: timeout ? 'TIMEOUT' : 'NETWORK',
        })
        log.warn('proxy gagal menghubungi service', { upstream: name, code: failure.code, ms: waited })
        settle(req, false)
        sendFailure(res, failure)
      },
    },
  })

  const router = Router()
  router.use(path, (req, res, next) => {
    req.startedAt = Date.now()
    next()
  })
  router.use(path, guard)
  router.use(proxy)
  return router
}
