import { useEffect, useMemo, useState } from 'react'
import { BrowserRouter, Routes, Route, NavLink, Navigate, useNavigate, useParams } from 'react-router-dom'
import { io } from 'socket.io-client'
import { QRCodeCanvas } from 'qrcode.react'
import {
  Bell, Car, ChevronRight, CircleUserRound, Clock3, LayoutDashboard, LocateFixed,
  LogOut, MapPin, Menu, Plus, Search, ShieldCheck, Sparkles, TicketCheck,
  X, CreditCard, TrendingUp, Building2, SlidersHorizontal
} from 'lucide-react'
import './App.css'

const API = 'http://localhost:5000/api'
const socket = io('http://localhost:5000')

async function api(path, options = {}) {
  const token = localStorage.getItem('parkease_token')
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers }
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.message || 'Something went wrong')
  return data
}

function Shell({ children }) {
  const [open, setOpen] = useState(false)
  const user = JSON.parse(localStorage.getItem('parkease_user') || 'null')
  const logout = () => { localStorage.clear(); window.location.href = '/login' }
  return (
    <div className="app-shell">
      <aside className={open ? 'sidebar open' : 'sidebar'}>
        <button className="close-menu" onClick={() => setOpen(false)}><X /></button>
        <NavLink className="brand" to="/" onClick={() => setOpen(false)}>
          <span className="brand-mark"><Car size={22} /></span>
          <span>ParkEase</span>
        </NavLink>
        <nav className="side-nav">
          <NavLink to="/" end><LayoutDashboard size={19} /> Find Parking</NavLink>
          <NavLink to="/bookings"><TicketCheck size={19} /> My Bookings</NavLink>
          <NavLink to="/vehicles"><Car size={19} /> My Vehicles</NavLink>
          {user?.role === 'admin' && <NavLink to="/admin"><Building2 size={19} /> Admin Console</NavLink>}
        </nav>
        <div className="sidebar-bottom">
          <button className="profile" onClick={logout}>
            <span className="avatar">{user?.name?.[0] || 'U'}</span>
            <span><b>{user?.name || 'Guest'}</b><small>{user?.email || 'ParkEase Member'}</small></span>
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      {open && <button className="menu-backdrop" onClick={() => setOpen(false)} aria-label="Close menu" />}
      <main>
        <header className="topbar">
          <button className="menu-button" onClick={() => setOpen(true)}><Menu /></button>
          <div className="topbar-actions">
            <button className="icon-button"><Bell size={19} /><span className="notification-dot" /></button>
            <span className="avatar small">{user?.name?.[0] || 'U'}</span>
          </div>
        </header>
        <div className="page">{children}</div>
      </main>
    </div>
  )
}

function Protected({ children }) {
  return localStorage.getItem('parkease_token') ? children : <Navigate to="/login" replace />
}

function Login() {
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const submit = async event => {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      const data = await api(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(form) })
      localStorage.setItem('parkease_token', data.accessToken)
      localStorage.setItem('parkease_refresh', data.refreshToken)
      localStorage.setItem('parkease_user', JSON.stringify(data.user))
      navigate(data.user.role === 'admin' ? '/admin' : '/')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return (
    <div className="auth-page">
      <div className="auth-visual">
        <NavLink className="brand light" to="/"><span className="brand-mark"><Car size={22} /></span><span>ParkEase</span></NavLink>
        <div className="auth-copy">
          <span className="eyebrow"><Sparkles size={15} /> Smart parking, simplified</span>
          <h1>Park smarter.<br />Arrive happier.</h1>
          <p>Discover and reserve the perfect parking spot in seconds.</p>
        </div>
      </div>
      <div className="auth-form-wrap">
        <form className="auth-form" onSubmit={submit}>
          <div className="auth-heading">
            <h2>{mode === 'login' ? 'Welcome back' : 'Create account'}</h2>
            <p>{mode === 'login' ? 'Sign in to continue to ParkEase' : 'Start reserving smarter parking today'}</p>
          </div>
          {mode === 'register' && <label>Full name<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Alex Morgan" required /></label>}
          <label>Email address<input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" required /></label>
          <label>Password<input type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="Minimum 6 characters" minLength="6" required /></label>
          {error && <div className="form-error">{error}</div>}
          <button className="primary full" disabled={busy}>{busy ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'} <ChevronRight size={18} /></button>
          <p className="auth-switch">
            {mode === 'login' ? 'New to ParkEase?' : 'Already have an account?'}
            <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}>{mode === 'login' ? 'Create account' : 'Sign in'}</button>
          </p>
          {mode === 'login' && <div className="demo-creds"><b>Demo accounts</b><span>admin@parkease.com / admin123</span><span>alex@example.com / user123</span></div>}
        </form>
      </div>
    </div>
  )
}

function FindParking() {
  const [lots, setLots] = useState([])
  const [search, setSearch] = useState('')
  const [maxDistance, setMaxDistance] = useState(10)
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    api('/lots').then(data => { setLots(data); setSelected(data[0]); setLoading(false) }).catch(() => setLoading(false))
    socket.on('availability:update', setLots)
    return () => socket.off('availability:update', setLots)
  }, [])
  const filtered = lots.filter(lot => `${lot.name} ${lot.address}`.toLowerCase().includes(search.toLowerCase())
    && lot.distance <= maxDistance)
  return (
    <div className="search-layout">
      <section className="lot-panel">
        <div className="section-heading">
          <div><span className="eyebrow muted">Parking near you</span><h1>Find a parking spot</h1></div>
          <button className="icon-button"><SlidersHorizontal size={18} /></button>
        </div>
        <div className="search-box">
          <Search size={19} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search location or parking area" />
          <button onClick={() => setSearch('')}><LocateFixed size={18} /></button>
        </div>
        <div className="filter-row">
          <button className="filter active">All spots</button>
          {[1, 3, 5].map(distance => <button key={distance} className={maxDistance === distance ? 'filter active' : 'filter'} onClick={() => setMaxDistance(distance)}>{distance} km</button>)}
          <button className={maxDistance === 10 ? 'filter active' : 'filter'} onClick={() => setMaxDistance(10)}>Any distance</button>
        </div>
        {loading ? <div className="skeleton-list"><div /><div /><div /></div> : (
          <div className="lot-list">
            {filtered.map(lot => (
              <button key={lot.id} className={selected?.id === lot.id ? 'lot-card selected' : 'lot-card'} onClick={() => setSelected(lot)}>
                <div className="lot-icon"><Building2 size={22} /></div>
                <div className="lot-info">
                  <div className="lot-title"><h3>{lot.name}</h3><span>★ {lot.rating}</span></div>
                  <p><MapPin size={14} /> {lot.address}</p>
                  <div className="lot-meta"><span className="available"><i /> {lot.available} spots</span><span>{lot.distance} km away</span><b>₹{lot.price}/hr</b></div>
                </div>
                <ChevronRight className="lot-arrow" size={19} />
              </button>
            ))}
          </div>
        )}
      </section>
      <section className="map-panel">
        <div className="map-grid" />
        {filtered.map((lot, index) => (
          <button key={lot.id} style={{ left: `${18 + (index % 3) * 27}%`, top: `${28 + (index % 2) * 34}%` }} className={selected?.id === lot.id ? 'map-pin active' : 'map-pin'} onClick={() => setSelected(lot)}>
            ₹{lot.price}
          </button>
        ))}
        {selected && (
          <div className="map-detail">
            <div className="map-detail-main"><div className="lot-icon"><Building2 size={20} /></div><div><h3>{selected.name}</h3><p>{selected.address}</p></div></div>
            <div className="map-detail-bottom"><span><b>{selected.available}</b> of {selected.total} available</span><NavLink className="primary" to={`/reserve/${selected.id}`}>Reserve <ChevronRight size={16} /></NavLink></div>
          </div>
        )}
      </section>
    </div>
  )
}

function Reserve() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [lot, setLot] = useState(null)
  const [vehicles, setVehicles] = useState([])
  const [vehicleId, setVehicleId] = useState('')
  const [duration, setDuration] = useState(2)
  const [type, setType] = useState('four')
  const [busy, setBusy] = useState(false)
  useEffect(() => { api(`/lots/${id}`).then(setLot).catch(console.error); api('/vehicles').then(data => { setVehicles(data); setVehicleId(data[0]?.id || '') }).catch(console.error) }, [id])
  const reserve = async () => {
    setBusy(true)
    try {
      const booking = await api('/bookings', { method: 'POST', body: JSON.stringify({ lotId: id, vehicleId, duration, type }) })
      navigate('/bookings', { state: { booking } })
    } catch (err) { alert(err.message) } finally { setBusy(false) }
  }
  if (!lot) return <div className="empty-state">Loading parking details...</div>
  const amount = lot.price * duration
  return (
    <div className="reserve-page">
      <div className="reserve-main">
        <button className="back-link" onClick={() => navigate(-1)}>← Back to search</button>
        <div className="section-heading"><div><span className="eyebrow muted">Complete reservation</span><h1>{lot.name}</h1></div></div>
        <div className="lot-summary"><div className="lot-icon large"><Building2 size={28} /></div><div><p><MapPin size={15} /> {lot.address}</p><span>{lot.category} parking · {lot.available} spots available</span></div></div>
        <div className="form-section">
          <h3>1. Select vehicle</h3>
          <div className="vehicle-options">
            {vehicles.map(vehicle => <button key={vehicle.id} className={vehicleId === vehicle.id ? 'vehicle-option selected' : 'vehicle-option'} onClick={() => { setVehicleId(vehicle.id); setType(vehicle.type) }}><span className="vehicle-icon"><Car size={20} /></span><span><b>{vehicle.number}</b><small>{vehicle.model}</small></span>{vehicleId === vehicle.id && <ShieldCheck size={18} />}</button>)}
            <NavLink className="vehicle-option add" to="/vehicles"><Plus size={20} /><span>Add vehicle</span></NavLink>
          </div>
        </div>
        <div className="form-section">
          <h3>2. Parking duration</h3>
          <div className="duration-options">{[1, 2, 3, 4, 6].map(hours => <button key={hours} className={duration === hours ? 'selected' : ''} onClick={() => setDuration(hours)}><b>{hours} hr</b><span>₹{lot.price * hours}</span></button>)}</div>
        </div>
      </div>
      <aside className="checkout-card">
        <h3>Booking summary</h3>
        <div className="summary-line"><span>Parking fee</span><b>₹{amount}</b></div>
        <div className="summary-line"><span>Duration</span><b>{duration} hours</b></div>
        <div className="summary-line"><span>Service fee</span><b>₹0</b></div>
        <div className="summary-total"><span>Total</span><b>₹{amount}</b></div>
        <button className="primary full" onClick={reserve} disabled={busy || !vehicleId}>{busy ? 'Reserving...' : 'Confirm & pay'} <ChevronRight size={18} /></button>
        <p className="secure-note"><ShieldCheck size={15} /> Secure reservation · Free cancellation in 5 min</p>
      </aside>
    </div>
  )
}

function Bookings() {
  const [bookings, setBookings] = useState([])
  const [selected, setSelected] = useState(null)
  useEffect(() => { api('/bookings').then(data => { setBookings(data); setSelected(data.at(-1) || null) }).catch(console.error) }, [])
  const cancel = async booking => {
    try { const updated = await api(`/bookings/${booking.id}/cancel`, { method: 'POST', body: '{}' }); setBookings(items => items.map(item => item.id === updated.id ? updated : item)); if (selected?.id === updated.id) setSelected(updated) } catch (err) { alert(err.message) }
  }
  const extend = async booking => {
    try { const updated = await api(`/bookings/${booking.id}/extend`, { method: 'POST', body: JSON.stringify({ hours: 1 }) }); setBookings(items => items.map(item => item.id === updated.id ? updated : item)); setSelected(updated) } catch (err) { alert(err.message) }
  }
  return (
    <div className="content-page">
      <div className="section-heading"><div><span className="eyebrow muted">Reservations</span><h1>My bookings</h1></div></div>
      {bookings.length === 0 ? <div className="empty-state"><TicketCheck size={38} /><h3>No bookings yet</h3><p>Reserve a parking spot to see it here.</p><NavLink className="primary" to="/">Find parking</NavLink></div> : (
        <div className="bookings-layout">
          <div className="booking-list">{bookings.map(booking => <button key={booking.id} className={selected?.id === booking.id ? 'booking-card selected' : 'booking-card'} onClick={() => setSelected(booking)}><div className="booking-icon"><Building2 /></div><div><h3>{booking.lotName}</h3><p>{booking.address}</p><span className={`status ${booking.status}`}>{booking.status}</span></div><b>₹{booking.amount}</b></button>)}</div>
          {selected && <div className="qr-card"><div className="qr-header"><span className={`status ${selected.status}`}>{selected.status}</span><b>{selected.code}</b></div><div className="qr-wrap">{selected.qr ? <img src={selected.qr} alt="Booking QR code" /> : <QRCodeCanvas value={selected.code} size={180} />}</div><h3>{selected.lotName}</h3><p>{selected.address}</p><div className="booking-actions"><button className="secondary" onClick={() => extend(selected)}>Extend 1 hr</button><button className="danger" onClick={() => cancel(selected)} disabled={selected.status === 'cancelled'}>Cancel</button></div></div>}
        </div>
      )}
    </div>
  )
}

function Vehicles() {
  const [vehicles, setVehicles] = useState([])
  const [form, setForm] = useState({ number: '', model: '', type: 'four', label: 'Personal vehicle' })
  useEffect(() => { api('/vehicles').then(setVehicles).catch(console.error) }, [])
  const submit = async event => {
    event.preventDefault()
    try { const vehicle = await api('/vehicles', { method: 'POST', body: JSON.stringify(form) }); setVehicles(items => [...items, vehicle]); setForm({ number: '', model: '', type: 'four', label: 'Personal vehicle' }) } catch (err) { alert(err.message) }
  }
  const remove = async id => { await api(`/vehicles/${id}`, { method: 'DELETE' }); setVehicles(items => items.filter(item => item.id !== id)) }
  return (
    <div className="content-page">
      <div className="section-heading"><div><span className="eyebrow muted">Garage</span><h1>My vehicles</h1></div></div>
      <div className="vehicles-layout">
        <div className="vehicle-grid">{vehicles.map(vehicle => <div className="vehicle-card" key={vehicle.id}><div className="vehicle-card-top"><span className="vehicle-icon"><Car /></span><button onClick={() => remove(vehicle.id)}>Remove</button></div><h3>{vehicle.number}</h3><p>{vehicle.model}</p><span className="vehicle-type">{vehicle.type === 'ev' ? 'Electric vehicle' : vehicle.type === 'two' ? 'Two wheeler' : 'Four wheeler'}</span></div>)}</div>
        <form className="add-vehicle" onSubmit={submit}><h3>Add a vehicle</h3><label>Registration number<input value={form.number} onChange={e => setForm({ ...form, number: e.target.value })} placeholder="KA01AB1234" required /></label><label>Vehicle model<input value={form.model} onChange={e => setForm({ ...form, model: e.target.value })} placeholder="Honda City" required /></label><label>Vehicle type<select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}><option value="two">Two wheeler</option><option value="four">Four wheeler</option><option value="ev">Electric vehicle</option></select></label><button className="primary full">Add vehicle <Plus size={17} /></button></form>
      </div>
    </div>
  )
}

function Admin() {
  const [stats, setStats] = useState(null)
  const [code, setCode] = useState('')
  useEffect(() => { api('/admin/analytics').then(setStats).catch(console.error) }, [])
  const verify = async action => { try { const result = await api('/admin/verify-qr', { method: 'POST', body: JSON.stringify({ code, action }) }); alert(`${action === 'checkout' ? 'Checked out' : 'Checked in'}: ${result.booking.lotName}`) } catch (err) { alert(err.message) } }
  return (
    <div className="content-page">
      <div className="section-heading"><div><span className="eyebrow muted">Operations</span><h1>Administrator dashboard</h1></div><button className="primary"><Plus size={17} /> Add parking lot</button></div>
      <div className="stat-grid">
        <div className="stat-card"><span className="stat-icon green"><TrendingUp /></span><p>Total revenue</p><h2>₹{stats?.revenue || 0}</h2><small>+12.5% this month</small></div>
        <div className="stat-card"><span className="stat-icon blue"><TicketCheck /></span><p>Reservations</p><h2>{stats?.reservations || 0}</h2><small>Across all locations</small></div>
        <div className="stat-card"><span className="stat-icon orange"><CircleUserRound /></span><p>Occupancy</p><h2>{stats?.occupancy || 0}%</h2><small>Current utilization</small></div>
        <div className="stat-card"><span className="stat-icon purple"><Building2 /></span><p>Parking lots</p><h2>{stats?.lots?.length || 0}</h2><small>Active facilities</small></div>
      </div>
      <div className="admin-layout">
        <div className="admin-table-card"><div className="card-heading"><h3>Parking locations</h3><button><SlidersHorizontal size={16} /> Manage</button></div><table><thead><tr><th>Location</th><th>Availability</th><th>Price/hr</th><th>Status</th></tr></thead><tbody>{stats?.lots?.map(lot => <tr key={lot.id}><td><b>{lot.name}</b><small>{lot.address}</small></td><td>{lot.available}/{lot.total}</td><td>₹{lot.price}</td><td><span className="status confirmed">Active</span></td></tr>)}</tbody></table></div>
        <div className="qr-verifier"><h3>QR verification</h3><p>Enter or scan a booking code to verify entry or exit.</p><input value={code} onChange={e => setCode(e.target.value)} placeholder="PE-12345678" /><div><button className="secondary" onClick={() => verify('checkin')}>Check in</button><button className="primary" onClick={() => verify('checkout')}>Check out</button></div></div>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<Protected><Shell><FindParking /></Shell></Protected>} />
        <Route path="/reserve/:id" element={<Protected><Shell><Reserve /></Shell></Protected>} />
        <Route path="/bookings" element={<Protected><Shell><Bookings /></Shell></Protected>} />
        <Route path="/vehicles" element={<Protected><Shell><Vehicles /></Shell></Protected>} />
        <Route path="/admin" element={<Protected><Shell><Admin /></Shell></Protected>} />
      </Routes>
    </BrowserRouter>
  )
}
