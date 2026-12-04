
// src/pages/CartPage.jsx
// Halaman keranjang dan ringkasan belanja.

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { getCartDetail } from '../api/aggregate'

import {
  clearCart,
  removeCartItem,
  updateCartItem,
} from '../api/cartApi'

import { createOrder } from '../api/orderApi'

import { useAuth } from '../auth/AuthContext'
import AsyncView from '../components/AsyncView'
import ProductArt from '../components/ProductArt'
import { useAsync } from '../hooks/useAsync'

import {
  describeError,
  formatRupiah,
} from '../utils/format'

export default function CartPage() {
  const { user } = useAuth()
  const userId = user.id // halaman ini hanya bisa dibuka setelah login (lihat RequireAuth)
  const navigate = useNavigate()

  const {
    loading,
    data,
    error,
    reload,
  } = useAsync(() => getCartDetail(userId), [userId])

  const [actionError, setActionError] = useState(null)
  const [placingOrder, setPlacingOrder] = useState(false)

  const totalQuantity = data
    ? data.items.reduce((sum, item) => sum + item.quantity, 0)
    : 0

  // Menjalankan aksi dan memuat ulang keranjang.
  async function run(action) {
    setActionError(null)

    try {
      await action()
      reload()
    } catch (err) {
      setActionError(err)
    }
  }

  // Checkout: ubah isi keranjang menjadi pesanan.
  async function handleCheckout() {
    setActionError(null)
    setPlacingOrder(true)

    try {
      await createOrder(userId)

      navigate('/orders', {
        state: { justOrdered: true },
      })
    } catch (err) {
      setActionError(err)
    } finally {
      setPlacingOrder(false)
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Belanjaanmu</p>
          <h1>Keranjang user {userId}</h1>
        </div>

        {data && data.items.length > 0 && (
          <span className="count-badge">
            {totalQuantity} item
          </span>
        )}
      </div>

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
        {data && data.items.length === 0 && (
          <div className="empty-state">
            <span className="empty-icon" aria-hidden="true">
              🛍️
            </span>

            <h2>Keranjang masih kosong</h2>

            <p className="muted">
              Yuk, isi dengan produk favoritmu dan tambahkan
              sedikit warna ke hari ini.
            </p>

            <Link className="btn btn-primary" to="/">
              Mulai belanja
            </Link>
          </div>
        )}

        {data && data.items.length > 0 && (
          <div className="cart-layout">
            <div className="cart-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Produk</th>
                    <th>Harga</th>
                    <th>Jumlah</th>
                    <th>Subtotal</th>
                    <th>Aksi</th>
                  </tr>
                </thead>

                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.id}>
                      <td className="cart-product-cell">
                        <div className="cart-product">
                          {item.product && (
                            <ProductArt
                              className="cart-art"
                              id={item.product.id}
                              name={item.product.name}
                              image={item.product.image}
                            />
                          )}

                          <span
                            className={
                              item.product
                                ? 'product-name'
                                : 'muted'
                            }
                          >
                            {item.product
                              ? item.product.name
                              : <em>Produk tidak tersedia</em>}
                          </span>
                        </div>
                      </td>

                      <td data-label="Harga">
                        {item.product
                          ? formatRupiah(item.product.price)
                          : '-'}
                      </td>

                      <td data-label="Jumlah">
                        <div className="qty-control">
                          <button
                            className="btn btn-qty"
                            type="button"
                            aria-label="Kurangi"
                            disabled={item.quantity <= 1}
                            onClick={() =>
                              run(() =>
                                updateCartItem(
                                  item.id,
                                  item.quantity - 1,
                                ),
                              )
                            }
                          >
                            -
                          </button>

                          <span className="qty">
                            {item.quantity}
                          </span>

                          <button
                            className="btn btn-qty"
                            type="button"
                            aria-label="Tambah"
                            onClick={() =>
                              run(() =>
                                updateCartItem(
                                  item.id,
                                  item.quantity + 1,
                                ),
                              )
                            }
                          >
                            +
                          </button>
                        </div>
                      </td>

                      <td data-label="Subtotal">
                        {item.product
                          ? formatRupiah(
                              Number(item.product.price) *
                                item.quantity,
                            )
                          : '-'}
                      </td>

                      <td data-label="Aksi">
                        <button
                          className="btn btn-danger btn-sm"
                          type="button"
                          onClick={() =>
                            run(() => removeCartItem(item.id))
                          }
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <aside className="summary-card">
              <h2>Ringkasan</h2>

              <div className="summary-row">
                <span>Jumlah item</span>
                <strong>{totalQuantity}</strong>
              </div>

              <div className="summary-row">
                <span>Jenis produk</span>
                <strong>{data.items.length}</strong>
              </div>

              <div className="summary-total">
                <span>Total</span>
                <strong>{formatRupiah(data.totalPrice)}</strong>
              </div>

              <button
                className="btn btn-primary"
                type="button"
                disabled={placingOrder}
                onClick={handleCheckout}
              >
                {placingOrder
                  ? 'Memproses pesanan…'
                  : 'Buat pesanan'}
              </button>

              <Link className="btn btn-secondary" to="/">
                Lanjut belanja
              </Link>

              <button
                className="btn btn-danger"
                type="button"
                onClick={() => run(() => clearCart(userId))}
              >
                Kosongkan keranjang
              </button>
            </aside>
          </div>
        )}
      </AsyncView>
    </section>
  )
}
