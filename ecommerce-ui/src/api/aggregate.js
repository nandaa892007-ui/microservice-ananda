// src/api/aggregate.js
// Penggabungan data katalog dilakukan di gateway lewat /catalog.

import { getCart } from './cartApi'
import { request } from './http'
import { getProduct } from './productApi'
import { getProductReviews } from './reviewApi'

const PRODUCT_URL = import.meta.env.VITE_PRODUCT_URL || 'http://localhost:8080'

// Daftar produk beserta ringkasan rating dari gateway /catalog.
// meta.stale: daftar produk berasal dari cadangan.
// meta.degraded: daftar service yang sedang bermasalah (mis. ['review-service']).
export async function getProductsWithRating() {
  const res = await request(PRODUCT_URL, '/catalog')
  const meta = res.meta ?? {
    stale: Boolean(res.stale),
    degraded: Array.isArray(res.degraded) ? res.degraded : [],
  }
  return {
    products: res.data ?? [],
    meta,
  }
}

// Detail produk beserta review. Produk wajib ada, review boleh gagal.
export async function getProductDetail(productId) {
  const [productResult, reviewResult] = await Promise.allSettled([
    getProduct(productId),
    getProductReviews(productId),
  ])

  if (productResult.status === 'rejected') {
    throw productResult.reason
  }

  return {
    product: productResult.value,
    reviews: reviewResult.status === 'fulfilled' ? reviewResult.value : null,
  }
}

// Detail keranjang beserta nama dan harga produk.
export async function getCartDetail(userId) {
  const cart = await getCart(userId)

  const items = await Promise.all(
    cart.items.map(async (item) => {
      try {
        const product = await getProduct(item.product_id)
        return { ...item, product }
      } catch {
        // Produk tidak ditemukan atau Product Service gagal.
        return { ...item, product: null }
      }
    }),
  )

  const totalPrice = items.reduce(
    (sum, item) => sum + (item.product ? Number(item.product.price) * item.quantity : 0),
    0,
  )

  return { items, totalPrice }
}
