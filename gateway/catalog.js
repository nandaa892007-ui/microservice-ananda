// gateway/catalog.js
import { Router } from 'express'
import { config } from './config.js'
import { upstreams } from './upstream.js'

export const catalog = Router()

const lastGood = { products: null, savedAt: 0 }

async function loadProducts() {
  try {
    const { data } = await upstreams.product.get('/products')
    lastGood.products = data
    lastGood.savedAt = Date.now()
    return { products: data, stale: false }
  } catch (error) {
    const fresh = Date.now() - lastGood.savedAt <= config.staleMaxMs
    if (lastGood.products && fresh) return { products: lastGood.products, stale: true }
    throw error
  }
}

async function loadRating(product) {
  try {
    const { data } = await upstreams.review.get(`/reviews/product/${product.id}`)
    return { ...product, rating: data.summary }
  } catch {
    return { ...product, rating: null }
  }
}

catalog.get('/catalog', async (req, res) => {
  const { products, stale } = await loadProducts()
  const data = await Promise.all(products.map(loadRating))

  const degraded = data.some((product) => product.rating === null) ? ['review-service'] : []
  if (stale) res.set('X-Cache', 'stale')

  res.json({
    message: 'Berhasil mengambil katalog',
    data,
    stale,
    degraded,
    meta: { stale, degraded },
  })
})
