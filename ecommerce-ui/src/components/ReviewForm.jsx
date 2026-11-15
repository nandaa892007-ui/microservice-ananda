
// src/components/ReviewForm.jsx
// Formulir untuk mengirim review ke review-service.

import { useState } from 'react'
import { createReview } from '../api/reviewApi'
import { describeError } from '../utils/format'

export default function ReviewForm({
  productId,
  userId,
  onCreated,
}) {
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()

    setSubmitting(true)
    setError(null)

    try {
      await createReview({
        productId,
        userId,
        rating,
        comment,
      })

      setComment('')
      onCreated()
    } catch (err) {
      setError(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <div className="form-heading">
        <h3>Tulis review</h3>
        <p className="muted">
          Bagikan pengalamanmu sebagai user {userId}.
        </p>
      </div>

      <label>
        Rating

        <select
          value={rating}
          onChange={(e) => setRating(Number(e.target.value))}
        >
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} bintang
            </option>
          ))}
        </select>
      </label>

      <label>
        Komentar

        <textarea
          rows="3"
          maxLength="1000"
          value={comment}
          placeholder="Ceritakan hal yang kamu suka…"
          onChange={(e) => setComment(e.target.value)}
        />
      </label>

      {error && (
        <p className="alert alert-error">
          {describeError(error)}
        </p>
      )}

      <button
        className="btn btn-primary"
        type="submit"
        disabled={submitting}
      >
        {submitting ? 'Mengirim…' : 'Kirim review'}
      </button>
    </form>
  )
}
