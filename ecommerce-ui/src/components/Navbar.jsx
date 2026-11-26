
// src/components/Navbar.jsx
// Navigasi dan pemilih user.

import { Link, NavLink } from 'react-router-dom'

const USERS = [1, 2, 3, 4, 5]

export default function Navbar({ userId, onUserChange }) {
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

          <NavLink to="/cart">
            Keranjang
          </NavLink>

          <NavLink to="/orders">
            Pesanan
          </NavLink>     
        </nav>

        <label className="user">
          <span className="user-label">User ID</span>

          <select
            value={userId}
            aria-label="Pilih user"
            onChange={(e) =>
              onUserChange(Number(e.target.value))
            }
          >
            {USERS.map((id) => (
              <option key={id} value={id}>
                User {id}
              </option>
            ))}
          </select>
        </label>
      </div>
    </header>
  )
}
