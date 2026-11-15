
 // src/api/aggregate.js
// Menggabungkan data dari beberapa service di frontend.

import { getCart } from './cartApi'
import { getProduct, getProducts } from './productApi'
import { getProductReviews } from './reviewApi'

// Daftar produk beserta rating.
export async function getProductsWithRating() {
  const products = await getProducts()

  return Promise.all(
    products.map(async (product) => {
      try {
        const { summary } = await getProductReviews(product.id)

        return {
          ...product,
          rating: summary,
        }
      } catch {
        // Jika review-service gagal, produk tetap ditampilkan.
        return {
          ...product,
          rating: null,
        }
      }
    }),
  )
}

// Detail produk beserta review.
export async function getProductDetail(productId) {
  const [productResult, reviewResult] = await Promise.allSettled([
    getProduct(productId),
    getProductReviews(productId),
  ])

  // Produk wajib berhasil dimuat.
  if (productResult.status === 'rejected') {
    throw productResult.reason
  }

  return {
    product: productResult.value,
    reviews:
      reviewResult.status === 'fulfilled'
        ? reviewResult.value
        : null,
  }
}

// Detail keranjang beserta nama dan harga produk.
export async function getCartDetail(userId) {
  const cart = await getCart(userId)

  const items = await Promise.all(
    cart.items.map(async (item) => {
      try {
        const product = await getProduct(item.product_id)

        return {
          ...item,
          product,
        }
      } catch {
        // Produk tidak ditemukan atau Product Service gagal.
        return {
          ...item,
          product: null,
        }
      }
    }),
  )

  const totalPrice = items.reduce(
    (sum, item) =>
      sum +
      (item.product
        ? Number(item.product.price) * item.quantity
        : 0),
    0,
  )

  return {
    items,
    totalPrice,
  }
}
