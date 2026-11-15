
// src/components/AsyncView.jsx
// Menampilkan status loading, error, atau konten.

export default function AsyncView({
  loading,
  error,
  onRetry,
  children,
}) {
  if (loading) {
    return (
      <div className="loading-state" role="status" aria-live="polite">
        <span className="loader" aria-hidden="true" />
        <p>Memuat konten…</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="alert alert-error">
        <p>{error.message}</p>

        <button
          className="btn btn-secondary btn-sm"
          type="button"
          onClick={onRetry}
        >
          Coba lagi
        </button>
      </div>
    )
  }

  return children
}
