
// src/pages/ProductDetailPage.jsx
// Halaman detail produk, rating, dan review.

import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import { getProductDetail } from '../api/aggregate'
import { addToCart } from '../api/cartApi'
import { deleteProduct } from '../api/productApi'
import { useAuth } from '../auth/AuthContext'

import AsyncView from '../components/AsyncView'
import ProductArt from '../components/ProductArt'
import ReviewForm from '../components/ReviewForm'
import StarRating from '../components/StarRating'

import { useAsync } from '../hooks/useAsync'
import {
  describeError,
  formatRupiah,
} from '../utils/format'

function describeStock(stock) {
  if (stock <= 0) {
    return { tone: 'out', label: 'Stok habis' }
  }

  if (stock <= 5) {
    return { tone: 'low', label: `Sisa ${stock}` }
  }

  return { tone: 'in', label: 'Stok tersedia' }
}

export default function ProductDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const {
    loading,
    data,
    error,
    reload,
  } = useAsync(() => getProductDetail(id), [id])

  const [quantity, setQuantity] = useState('1')
  const [cartMessage, setCartMessage] = useState(null)

  async function handleAddToCart() {
    // Belum login: arahkan ke halaman login, lalu kembali ke produk ini.
    if (!user) {
      navigate('/login', { state: { from: location.pathname } })
      return
    }

    const amount = Math.max(1, Number(quantity) || 1)

    try {
      await addToCart(user.id, Number(id), amount)

      setCartMessage({
        type: 'success',
        text: 'Produk masuk ke keranjang.',
      })
    } catch (err) {
      setCartMessage({
        type: 'error',
        text: describeError(err),
      })
    }
  }

  async function handleDelete() {
    try {
      await deleteProduct(id)
      navigate('/')
    } catch (err) {
      setCartMessage({
        type: 'error',
        text: describeError(err),
      })
    }
  }

  return (
    <section>
      <Link className="back-link" to="/">
        <span aria-hidden="true">←</span>
        Kembali ke daftar produk
      </Link>

      <AsyncView
        loading={loading}
        error={error}
        onRetry={reload}
      >
        {data && (
          <>
            <div className="detail-grid">
              <div className="detail-art-wrap">
                <ProductArt
                  className="detail-art"
                  id={data.product.id}
                  name={data.product.name}
                  image={data.product.image}
                />
              </div>

              <div className="detail-info">
                <p className="eyebrow">Produk pilihan</p>

                <h1>{data.product.name}</h1>

                {data.product.description && (
                  <p className="detail-desc">
                    {data.product.description}
                  </p>
                )}

                <div className="detail-rating">
                  {data.reviews ? (
                    <StarRating
                      average={data.reviews.summary.average_rating}
                      total={data.reviews.summary.total_reviews}
                    />
                  ) : (
                    <span className="muted">
                      Rating belum tersedia
                    </span>
                  )}
                </div>

                <div className="detail-price-row">
                  <p className="detail-price">
                    {formatRupiah(data.product.price)}
                  </p>

                  <span
                    className={`stock ${
                      describeStock(Number(data.product.stock)).tone
                    }`}
                  >
                    {describeStock(Number(data.product.stock)).label}
                  </span>
                </div>

                <div className="buy-box">
                  <label className="qty-field" htmlFor="quantity">
                    Jumlah

                    <input
                      id="quantity"
                      type="number"
                      min="1"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                    />
                  </label>

                  <button
                    className="btn btn-primary btn-lg"
                    type="button"
                    onClick={handleAddToCart}
                  >
                    Masukkan ke keranjang
                  </button>

                  {user?.role === 'admin' && (
                    <button
                      className="btn btn-lg danger"
                      type="button"
                      onClick={handleDelete}
                    >
                      Hapus produk
                    </button>
                  )}
                </div>

                {cartMessage && (
                  <p className={`alert alert-${cartMessage.type}`}>
                    {cartMessage.text}
                  </p>
                )}
              </div>
            </div>

            <div className="reviews-section">
              <div className="reviews-head">
                <div>
                  <p className="eyebrow">Ulasan</p>
                  <h2>Kata pembeli</h2>
                </div>

                {data.reviews &&
                  data.reviews.summary.total_reviews > 0 && (
                    <span className="count-badge">
                      {data.reviews.summary.total_reviews} ulasan
                    </span>
                  )}
              </div>

              {data.reviews ? (
                <ul className="reviews">
                  {data.reviews.reviews.map((review) => (
                    <li className="review-card" key={review.id}>
                      <div className="review-head">
                        <span className="avatar" aria-hidden="true">
                          U{review.user_id}
                        </span>

                        <div className="review-author">
                          <strong>User {review.user_id}</strong>
                          <small className="muted">
                            {new Date(review.created_at)
                              .toLocaleDateString('id-ID')}
                          </small>
                        </div>

                        <StarRating
                          average={review.rating}
                          total={1}
                          compact
                        />
                      </div>

                      <p>
                        {review.comment || (
                          <em className="muted">
                            Tanpa komentar
                          </em>
                        )}
                      </p>
                    </li>
                  ))}

                  {data.reviews.reviews.length === 0 && (
                    <li className="review-empty">
                      Belum ada review. Jadilah yang pertama
                      berbagi pengalaman.
                    </li>
                  )}
                </ul>
              ) : (
                <p className="alert alert-error">
                  Review tidak dapat dimuat saat ini.
                </p>
              )}

              <ReviewForm
                productId={Number(id)}
                onCreated={reload}
              />
            </div>
          </>
        )}
      </AsyncView>
    </section>
  )
}
