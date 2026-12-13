// gateway/config.js
function number(name, fallback) {
  const raw = process.env[name]
  if (raw === undefined || raw === '') return fallback
  const value = Number(raw)
  return Number.isFinite(value) ? value : fallback
}

export const config = {
  port: number('PORT', 8080),

  services: {
    product: { name: 'product-service', url: process.env.PRODUCT_URL ?? 'http://localhost:3000' },
    cart: { name: 'cart-service', url: process.env.CART_URL ?? 'http://localhost:3001' },
    review: { name: 'review-service', url: process.env.REVIEW_URL ?? 'http://localhost:3002' },
    order: { name: 'order-service', url: process.env.ORDER_URL ?? 'http://localhost:3003' },
  },

  // Timeout proxy (ms)
  proxyTimeoutMs: number('PROXY_TIMEOUT_MS', 3000),

  // Pemanggilan internal gateway (/catalog)
  upstreamTimeoutMs: number('UPSTREAM_TIMEOUT_MS', 800),
  retries: number('UPSTREAM_RETRIES', 2),
  retryBaseMs: number('RETRY_BASE_MS', 100),
  retryCapMs: number('RETRY_CAP_MS', 1000),
  budgetMs: number('REQUEST_BUDGET_MS', 2500),

  // Circuit breaker
  breakerThreshold: number('BREAKER_THRESHOLD', 5),
  breakerResetMs: number('BREAKER_RESET_MS', 10000),

  // Fallback stale cache (10 menit)
  staleMaxMs: number('STALE_MAX_MS', 10 * 60 * 1000),
}
