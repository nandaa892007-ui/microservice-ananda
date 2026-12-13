
// src/api/productApi.js
// Client untuk product-service.

import { request } from './http'

const BASE_URL = import.meta.env.VITE_PRODUCT_URL || 'http://localhost:8080'

// Mengambil seluruh produk.
export const getProducts = () =>
  request(BASE_URL, '/products').then((res) => res.data)

// Mengambil detail satu produk berdasarkan ID.
export const getProduct = (id) =>
  request(BASE_URL, `/products/${id}`).then((res) => res.data)

// Hanya admin yang boleh. Pemeriksaannya dilakukan gateway.
export const deleteProduct = (id) =>
  request(BASE_URL, `/products/${id}`, { method: 'DELETE' })
