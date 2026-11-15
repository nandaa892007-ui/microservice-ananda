
// src/api/orderApi.js
// Client untuk order-service.

import { request } from './http'

const BASE_URL = import.meta.env.VITE_ORDER_URL

// Mengambil daftar pesanan milik user (terbaru di atas).
export const getUserOrders = (userId) =>
  request(BASE_URL, `/orders/user/${userId}`).then((res) => res.data)

// Mengambil detail satu pesanan.
export const getOrder = (id) =>
  request(BASE_URL, `/orders/${id}`).then((res) => res.data)
