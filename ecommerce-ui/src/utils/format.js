
// src/utils/format.js
// Fungsi pembantu untuk format harga dan error.

const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

export const formatRupiah = (value) =>
  rupiah.format(Number(value))

const dateTime = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

// Tanggal transaksi dalam format Indonesia.
export const formatDateTime = (value) => {
  if (!value) {
    return '—'
  }

  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? '—'
    : dateTime.format(date)
}

export function describeError(error) {
  const details = error.errors
    ? Object.values(error.errors).flat()
    : []

  return details.length
    ? `${error.message}: ${details.join(', ')}`
    : error.message
}
