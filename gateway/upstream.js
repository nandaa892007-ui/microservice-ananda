// gateway/upstream.js
import { config } from './config.js'
import { UpstreamError } from './failures.js'
import { createBreaker, retry } from './resilience.js'

const RETRYABLE_STATUS = new Set([408, 429, 502, 503, 504])

export const isServiceFailure = (error) =>
  error instanceof UpstreamError && (error.status === 0 || error.status >= 500)

export const isRetryable = (error) =>
  error instanceof UpstreamError && (error.status === 0 || RETRYABLE_STATUS.has(error.status))

function parseRetryAfter(value) {
  if (!value) return undefined
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000)
  const date = Date.parse(value)
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now())
}

async function attempt(service, url, timeoutMs, headers) {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(Math.max(1, timeoutMs)),
    })
    if (!response.ok) {
      response.body?.cancel().catch(() => {})
      throw new UpstreamError(`${service} menjawab ${response.status}`, {
        service,
        status: response.status,
        code: 'HTTP',
        retryAfterMs: parseRetryAfter(response.headers.get('retry-after')),
      })
    }
    return await response.json()
  } catch (error) {
    if (error instanceof UpstreamError) throw error
    const timeout = error.name === 'TimeoutError'
    throw new UpstreamError(`${service} ${timeout ? 'terlalu lama menjawab' : 'tidak dapat dihubungi'}`, {
      service,
      code: timeout ? 'TIMEOUT' : 'NETWORK',
    })
  }
}

export function createUpstream(key) {
  const { name, url } = config.services[key]
  const breaker = createBreaker({
    name,
    failureThreshold: config.breakerThreshold,
    resetMs: config.breakerResetMs,
    isFailure: isServiceFailure,
  })

  // Komposisi: retry membungkus breaker, breaker membungkus timeout per percobaan.
  function get(path, { headers, budgetMs = config.budgetMs } = {}) {
    return retry(
      ({ remainingMs }) => {
        const timeoutMs = Math.max(1, Math.min(config.upstreamTimeoutMs, remainingMs))
        return breaker.execute(() => attempt(name, url + path, timeoutMs, headers))
      },
      {
        retries: config.retries,
        baseMs: config.retryBaseMs,
        capMs: config.retryCapMs,
        budgetMs,
        shouldRetry: isRetryable,
      },
    )
  }

  return { name, url, get, breaker }
}

export const upstreams = {
  product: createUpstream('product'),
  cart: createUpstream('cart'),
  review: createUpstream('review'),
  order: createUpstream('order'),
}
