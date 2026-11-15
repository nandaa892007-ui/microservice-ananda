
// src/components/ProductCard.jsx
// Kartu produk pada halaman daftar.

import { Link } from 'react-router-dom'
import { formatRupiah } from '../utils/format'
import ProductArt from './ProductArt'
import StarRating from './StarRating'

function describeStock(stock) {
  if (stock <= 0) {
    return { tone: 'out', label: 'Stok habis' }
  }

  if (stock <= 5) {
    return { tone: 'low', label: `Sisa ${stock}` }
  }

  return { tone: 'in', label: 'Stok tersedia' }
}

export default function ProductCard({ product }) {
  const { id, name, image, price, stock, rating } = product
  const stockInfo = describeStock(Number(stock))

  return (
    <article className="card">
      <ProductArt
        className="card-art"
        id={id}
        name={name}
        image={image}
      />

      <div className="card-body">
        <div className="card-rating">
          {rating ? (
            <StarRating
              average={rating.average_rating}
              total={rating.total_reviews}
            />
          ) : (
            <span className="muted">
              Rating belum tersedia
            </span>
          )}

          <span className={`stock ${stockInfo.tone}`}>
            {stockInfo.label}
          </span>
        </div>

        <h3>
          <Link to={`/products/${id}`}>
            {name}
          </Link>
        </h3>

        <div className="card-footer">
          <p className="price">
            {formatRupiah(price)}
          </p>

          <Link
            className="card-cta"
            to={`/products/${id}`}
          >
            Detail <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </article>
  )
}
