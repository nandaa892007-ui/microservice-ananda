
// src/api/reviewApi.js
// Client untuk review-service.

import { request } from './http'

const BASE_URL = import.meta.env.VITE_REVIEW_URL || 'http://localhost:8080'

// Mengambil semua review berdasarkan ID produk.
export const getProductReviews = (productId) =>
  request(BASE_URL, `/reviews/product/${productId}`).then(
    (res) => res.data,
  )

// Mengirim review baru.
export const createReview = ({ productId, userId, rating, comment }) =>
  request(BASE_URL, '/reviews', {
    method: 'POST',
    body: {
      product_id: productId,
      user_id: userId,
      rating,
      comment,
    },
  }).then((res) => res.data)
