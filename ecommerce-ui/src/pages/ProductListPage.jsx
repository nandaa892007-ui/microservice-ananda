// src/pages/ProductListPage.jsx
// Halaman daftar produk dan rating beserta indikator fallback (stale / degraded).

import { Link } from 'react-router-dom'

import { getProductsWithRating } from '../api/aggregate'
import AsyncView from '../components/AsyncView'
import ProductCard from '../components/ProductCard'
import { useAsync } from '../hooks/useAsync'
import { productImageSrc } from '../utils/image'

const HERO_TILES = [
  { className: 'tile-1', badge: 'Baru', symbol: '✿' },
  { className: 'tile-2', badge: 'Favorit', symbol: '◈' },
  { className: 'tile-3', badge: 'Hemat', symbol: '✦' },
]

export default function ProductListPage() {
  const {
    loading,
    data,
    error,
    reload,
  } = useAsync(getProductsWithRating)

  const products = data?.products ?? []
  const meta = data?.meta ?? { stale: false, degraded: [] }
  const featured = products.slice(0, HERO_TILES.length)

  return (
    <section>
      <div className="hero">
        <div className="hero-content">
          <p className="eyebrow">
            <span className="dot" aria-hidden="true" />
            Kurasi pilihan
          </p>

          <h1>
            Belanja lebih hidup,{' '}
            <span>tampil lebih berwarna.</span>
          </h1>

          <p className="lead">
            Temukan produk favorit dengan harga jujur,
            stok terbaru, dan ulasan asli dari pembeli.
            Satu klik, warna baru untuk harimu.
          </p>

          <div className="hero-actions">
            <a className="btn btn-primary btn-lg" href="#katalog">
              Jelajahi produk
              <span aria-hidden="true">↓</span>
            </a>

            <Link className="btn btn-secondary btn-lg" to="/cart">
              Buka keranjang
            </Link>
          </div>

          <div className="hero-stats">
            <span>
              <strong>{data ? products.length : '—'}</strong>
              produk pilihan
            </span>

            <span className="hero-stats-divider" aria-hidden="true" />

            <span>
              <strong>★</strong>
              ulasan asli pembeli
            </span>
          </div>
        </div>

        <div className="hero-art" aria-hidden="true">
          {HERO_TILES.map((tile, index) => {
            const photo = productImageSrc(featured[index]?.image)

            return (
              <div
                className={`hero-tile ${tile.className}`}
                key={tile.badge}
              >
                {photo && (
                  <img
                    className="tile-photo"
                    src={photo}
                    alt=""
                    loading="eager"
                    decoding="async"
                  />
                )}

                <span className="tile-badge">{tile.badge}</span>

                {!photo && (
                  <span className="tile-letter">{tile.symbol}</span>
                )}

                {photo && <span className="tile-shade" />}

                <span className="tile-bars">
                  <span />
                  <span />
                </span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="section-head" id="katalog">
        <div>
          <p className="eyebrow">Katalog</p>
          <h2>Pilih favoritmu</h2>
          <p className="muted section-sub">
            Setiap produk punya warna, semua punya kualitas.
          </p>
        </div>

        {data && (
          <span className="count-badge">
            {products.length} produk
          </span>
        )}
      </div>

      <AsyncView
        loading={loading}
        error={error}
        onRetry={reload}
      >
        {data && meta.stale && (
          <div className="alert alert-warning" role="status" style={{ marginBottom: '1rem' }}>
            <p>
              Menampilkan data cadangan terakhir yang tersimpan karena layanan produk sedang bermasalah. Stok dan harga mungkin belum yang terbaru.
            </p>
          </div>
        )}

        {data && meta.degraded?.length > 0 && (
          <div className="alert alert-info" role="status" style={{ marginBottom: '1rem' }}>
            <p>
              Sebagian fitur sedang terbatas ({meta.degraded.join(', ')} tidak merespons). Rating produk untuk sementara tidak tersedia.
            </p>
          </div>
        )}

        {data && products.length === 0 && (
          <p className="muted">
            Belum ada produk yang tersedia.
          </p>
        )}

        {data && products.length > 0 && (
          <div className="grid">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
              />
            ))}
          </div>
        )}
      </AsyncView>
    </section>
  )
}
