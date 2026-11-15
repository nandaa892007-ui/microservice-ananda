
// src/utils/image.js
// Mengubah data gambar produk menjadi sumber gambar yang aman.

const MIME_SIGNATURES = [
  { prefix: '/9j/', mime: 'image/jpeg' },
  { prefix: 'iVBORw0KGgo', mime: 'image/png' },
  { prefix: 'R0lGOD', mime: 'image/gif' },
  { prefix: 'UklGR', mime: 'image/webp' },
  { prefix: 'PHN2Zy', mime: 'image/svg+xml' },
]

export function productImageSrc(image) {
  if (typeof image !== 'string') {
    return null
  }

  const value = image.trim()

  if (!value) {
    return null
  }

  // Deteksi Base64 lebih dulu. Base64 JPEG diawali "/9j/",
  // jadi tidak boleh dianggap sebagai path publik.
  const signature = MIME_SIGNATURES.find(({ prefix }) =>
    value.startsWith(prefix),
  )

  if (signature) {
    return `data:${signature.mime};base64,${value}`
  }

  // Sudah berupa data URI, URL, atau path publik.
  if (/^(data:image\/|https?:\/\/|\/)/i.test(value)) {
    return value
  }

  return `data:image/jpeg;base64,${value}`
}
