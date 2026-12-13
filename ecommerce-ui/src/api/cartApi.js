
// src/api/cartApi.js
// Client untuk cart-service.

import { request } from './http'

const BASE_URL = import.meta.env.VITE_CART_URL || 'http://localhost:8080'

// Mengambil keranjang berdasarkan user ID.
export const getCart = (userId) =>
  request(BASE_URL, `/carts/${userId}`).then((res) => res.data)

// Menambahkan produk ke keranjang.
export const addToCart = (userId, productId, quantity) => 
  request(BASE_URL, '/carts', {
    method: 'POST',
    body: {
      user_id: userId,
      product_id: productId,
      quantity,
    },
  }).then((res) => res.data)

// Mengubah jumlah produk dalam keranjang.
export const updateCartItem = (itemId, quantity) =>
  request(BASE_URL, `/carts/items/${itemId}`, {
    method: 'PUT',
    body: { quantity },
  }).then((res) => res.data)

// Menghapus satu item dari keranjang.
export const removeCartItem = (itemId) =>
  request(BASE_URL, `/carts/items/${itemId}`, {
    method: 'DELETE',
  })

// Mengosongkan seluruh keranjang milik user.
export const clearCart = (userId) =>
  request(BASE_URL, `/carts/${userId}`, {
    method: 'DELETE',
  })
