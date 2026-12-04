// src/components/Navbar.jsx
// Menu navigasi, nama user yang sedang login, dan tombol keluar.

import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

export default function Navbar() {
  const { user, logout } = useAuth()

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link
          className="brand"
          to="/"
          aria-label="Toko Online, kembali ke beranda"
        >
          <span className="brand-text">
            Toko <em>Online</em>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Navigasi utama">
          <NavLink to="/" end>
            Produk
          </NavLink>

          <NavLink to="/cart">Keranjang</NavLink>

          <NavLink to="/orders">Pesanan</NavLink>
        </nav>

        {user ? (
          <div className="user">
            <span>
              {user.name}
              {user.role === 'admin' && ' (admin)'}
            </span>
            <button
              className="btn btn-secondary btn-sm"
              type="button"
              onClick={logout}
            >
              Keluar
            </button>
          </div>
        ) : (
          <NavLink className="btn btn-primary btn-sm" to="/login">
            Masuk
          </NavLink>
        )}
      </div>
    </header>
  )
}
