
// src/pages/OrdersPage.jsx
// Riwayat pesanan milik user beserta status dan totalnya.

import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

import {
  getUserOrders,
  payOrder,
} from '../api/orderApi'
import { useAuth } from '../auth/AuthContext'
import AsyncView from '../components/AsyncView'
import ProductArt from '../components/ProductArt'
import { useAsync } from '../hooks/useAsync'
import {
  describeError,
  formatDateTime,
  formatRupiah,
} from '../utils/format'

const STATUS_MAP = {
  PENDING: { label: 'Menunggu Pembayaran', tone: 'pending' },
  PAID: { label: 'Diproses', tone: 'processing' },
  SHIPPED: { label: 'Dikirim', tone: 'shipped' },
  COMPLETED: { label: 'Selesai', tone: 'done' },
  CANCELLED: { label: 'Dibatalkan', tone: 'cancelled' },
}

function describeStatus(status) {
  return (
    STATUS_MAP[status] ?? {
      label: status || 'Tidak diketahui',
      tone: 'default',
    }
  )
}

function invoiceNumber(id) {
  return `INV-${String(id).padStart(6, '0')}`
}

export default function OrdersPage() {
  const { user } = useAuth()
  const userId = user.id // halaman ini hanya bisa dibuka setelah login (lihat RequireAuth)
  const location = useLocation()

  const {
    loading,
    data,
    error,
    reload,
  } = useAsync(() => getUserOrders(userId), [userId])

  const [actionError, setActionError] = useState(null)
  const [notice, setNotice] = useState(
    location.state?.justOrdered
      ? 'Pesanan berhasil dibuat. Selesaikan pembayaran agar pesanan diproses.'
      : null,
  )
  const [payingId, setPayingId] = useState(null)

  const orders = data
    ? [...data].sort(
        (a, b) =>
          new Date(b.created_at) - new Date(a.created_at),
      )
    : []

  // Simulasi pembayaran untuk pesanan yang masih menunggu.
  async function handlePay(orderId) {
    setActionError(null)
    setNotice(null)
    setPayingId(orderId)

    try {
      await payOrder(orderId)

      setNotice('Pembayaran berhasil. Pesanan sedang diproses.')
      reload()
    } catch (err) {
      setActionError(err)
    } finally {
      setPayingId(null)
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Riwayat transaksi</p>
          <h1>Pesanan user {userId}</h1>
        </div>

        {orders.length > 0 && (
          <span className="count-badge">
            {orders.length} pesanan
          </span>
        )}
      </div>

      {notice && (
        <p className="alert alert-success">{notice}</p>
      )}

      {actionError && (
        <p className="alert alert-error">
          {describeError(actionError)}
        </p>
      )}

      <AsyncView
        loading={loading}
        error={error}
        onRetry={reload}
      >
        {orders.length === 0 && (
          <div className="empty-state">
            <span className="empty-icon" aria-hidden="true">
              📦
            </span>

            <h2>Belum ada pesanan</h2>

            <p className="muted">
              Pesanan yang sudah kamu buat akan tampil di sini
              lengkap dengan status, tanggal, dan totalnya.
            </p>

            <Link className="btn btn-primary" to="/">
              Mulai belanja
            </Link>
          </div>
        )}

        {orders.length > 0 && (
          <div className="orders">
            {orders.map((order) => {
              const status = describeStatus(order.status)
              const items = order.items ?? []

              const totalQuantity = items.reduce(
                (sum, item) => sum + Number(item.quantity || 0),
                0,
              )

              return (
                <article className="order-card" key={order.id}>
                  <header className="order-head">
                    <div className="order-meta">
                      <span className="order-invoice">
                        {invoiceNumber(order.id)}
                      </span>

                      <span className="order-date">
                        {formatDateTime(order.created_at)}
                      </span>
                    </div>

                    <div className="order-actions">
                      {order.status === 'PENDING' && (
                        <button
                          className="btn btn-primary btn-sm"
                          type="button"
                          disabled={payingId === order.id}
                          onClick={() => handlePay(order.id)}
                        >
                          {payingId === order.id
                            ? 'Memproses…'
                            : 'Bayar sekarang'}
                        </button>
                      )}

                      <span
                        className={`order-status ${status.tone}`}
                      >
                        {status.label}
                      </span>
                    </div>
                  </header>

                  <ul className="order-items">
                    {items.length === 0 && (
                      <li className="order-item">
                        <span className="muted">
                          Detail item tidak tersedia.
                        </span>
                      </li>
                    )}

                    {items.map((item, index) => (
                      <li
                        className="order-item"
                        key={`${order.id}-${item.product_id}-${index}`}
                      >
                        <ProductArt
                          className="order-art"
                          id={item.product_id}
                          name={item.product_name}
                        />

                        <div className="order-item-info">
                          <span className="order-item-name">
                            {item.product_name}
                          </span>

                          <span className="order-item-qty">
                            {item.quantity} ×{' '}
                            {formatRupiah(item.unit_price)}
                          </span>
                        </div>

                        <span className="order-item-subtotal">
                          {formatRupiah(item.subtotal)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <footer className="order-foot">
                    <span className="order-count">
                      {totalQuantity} item · {items.length} produk
                    </span>

                    <span className="order-total">
                      <small>Total</small>
                      <strong>
                        {formatRupiah(order.total_amount)}
                      </strong>
                    </span>
                  </footer>
                </article>
              )
            })}
          </div>
        )}
      </AsyncView>
    </section>
  )
}
