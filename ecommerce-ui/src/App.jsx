
// src/App.jsx
// Kerangka utama aplikasi dan routing.

import { useState } from 'react'
import { Route, Routes } from 'react-router-dom'

import Navbar from './components/Navbar'

import CartPage from './pages/CartPage'
import OrdersPage from './pages/OrdersPage'
import ProductDetailPage from './pages/ProductDetailPage'
import ProductListPage from './pages/ProductListPage'

export default function App() {
  const [userId, setUserId] = useState(
    () => Number(localStorage.getItem('userId')) || 1,
  )

  function changeUser(value) {
    setUserId(value)
    localStorage.setItem('userId', String(value))
  }

  return (
    <>
      <Navbar
        userId={userId}
        onUserChange={changeUser}
      />

      <main className="container">
        <Routes>
          <Route
            path="/"
            element={<ProductListPage />}
          />

          <Route
            path="/products/:id"
            element={<ProductDetailPage userId={userId} />}
          />

          <Route
            path="/cart"
            element={<CartPage userId={userId} />}
          />

          <Route
            path="/orders"
            element={<OrdersPage userId={userId} />}
          />

          <Route
            path="*"
            element={<p>Halaman tidak ditemukan.</p>}
          />
        </Routes>
      </main>
    </>
  )
}
