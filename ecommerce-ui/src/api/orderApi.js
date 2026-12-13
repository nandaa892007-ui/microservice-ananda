
// src/api/orderApi.js
// Client untuk order-service.

import { request } from './http'

const BASE_URL = import.meta.env.VITE_ORDER_URL || 'http://localhost:8080'

// Mengambil daftar pesanan milik user (terbaru di atas).
export const getUserOrders = (userId) =>
  request(BASE_URL, `/orders/user/${userId}`).then((res) => res.data)

// Mengambil detail satu pesanan.
export const getOrder = (id) =>
  request(BASE_URL, `/orders/${id}`).then((res) => res.data)

// Membuat pesanan baru dari seluruh isi keranjang user.
export const createOrder = (userId) =>
  request(BASE_URL, '/orders', {
    method: 'POST',
    body: { user_id: userId },
  }).then((res) => res.data)

// Simulasi pembayaran pesanan (PENDING -> PAID).
export const payOrder = (id) =>
  request(BASE_URL, `/orders/${id}/pay`, {
    method: 'PATCH',
  }).then((res) => res.data)
