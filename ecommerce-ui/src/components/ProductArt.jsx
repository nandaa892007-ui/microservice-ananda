
// src/components/ProductArt.jsx
// Panel gambar produk dengan gradasi sebagai fallback.

import { productImageSrc } from '../utils/image'

const TONE_COUNT = 6

export default function ProductArt({
  id,
  name = '',
  image = null,
  className = '',
}) {
  const tone = Math.abs(Number(id) || 0) % TONE_COUNT
  const initial = name.trim().charAt(0).toUpperCase() || '✦'
  const src = productImageSrc(image)

  return (
    <div
      className={`product-art ${className}`.trim()}
      data-tone={tone}
      aria-hidden="true"
    >
      <span className="art-glow" />
      <span className="art-ring" />
      <span className="art-dots" />
      <span className="art-initial">{initial}</span>

      {src && (
        <img
          key={src}
          className="art-image"
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={(event) => {
            event.currentTarget.hidden = true
          }}
        />
      )}

      <span className="art-spark">✦</span>
    </div>
  )
}
