import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import QRCode from 'qrcode'

const app = express()
const httpServer = createServer(app)
const io = new Server(httpServer, { cors: { origin: process.env.CLIENT_URL || 'http://localhost:5173' } })

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }))
app.use(express.json())

const lots = [
  { id: '1', name: 'Central Plaza Parking', address: 'MG Road, Bengaluru', lat: 12.9716, lng: 77.5946, distance: 0.8, available: 42, total: 120, price: 40, rating: 4.8, category: 'Covered', slots: { two: 18, four: 16, ev: 5, valet: 3 } },
  { id: '2', name: 'Skyline City Mall', address: 'Residency Road, Bengaluru', lat: 12.9729, lng: 77.6097, distance: 1.4, available: 28, total: 95, price: 35, rating: 4.6, category: 'Covered', slots: { two: 10, four: 12, ev: 4, valet: 2 } },
  { id: '3', name: 'Tech Park Parking', address: 'Outer Ring Road, Bengaluru', lat: 12.9352, lng: 77.6245, distance: 3.2, available: 67, total: 180, price: 30, rating: 4.7, category: 'Open', slots: { two: 25, four: 30, ev: 8, valet: 4 } },
  { id: '4', name: 'Metro Station Parking', address: 'Indiranagar, Bengaluru', lat: 12.9784, lng: 77.6408, distance: 4.1, available: 12, total: 60, price: 25, rating: 4.4, category: 'Open', slots: { two: 5, four: 4, ev: 2, valet: 1 } }
]

const users = [
  { id: 'admin-1', name: 'ParkEase Admin', email: 'admin@parkease.com', password: bcrypt.hashSync('admin123', 10), role: 'admin' },
  { id: 'user-1', name: 'Alex ', email: 'alex@example.com', password: bcrypt.hashSync('user123', 10), role: 'user' }
]
let bookings = []
let vehicles = [
  { id: 'v1', label: 'Daily commute', number: 'AP01AB1234', type: 'four', model: 'Honda City' },
  { id: 'v2', label: 'EV', number: 'AP02EV8899', type: 'ev', model: 'Tata Nexon EV' }
]

const accessSecret = process.env.JWT_ACCESS_SECRET || 'parkease-access-dev'
const refreshSecret = process.env.JWT_REFRESH_SECRET || 'parkease-refresh-dev'

function auth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) return res.status(401).json({ message: 'Authentication required' })
  try { req.user = jwt.verify(token, accessSecret); next() } catch { res.status(401).json({ message: 'Invalid or expired token' }) }
}

function admin(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ message: 'Administrator access required' })
  next()
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok', database: mongoose.connection.readyState === 1 ? 'connected' : 'demo mode' }))
app.get('/api/lots', (req, res) => {
  const { search = '', maxDistance } = req.query
  let result = lots.filter(lot => `${lot.name} ${lot.address}`.toLowerCase().includes(String(search).toLowerCase()))
  if (maxDistance) result = result.filter(lot => lot.distance <= Number(maxDistance))
  res.json(result)
})
app.get('/api/lots/:id', (req, res) => {
  const lot = lots.find(item => item.id === req.params.id)
  lot ? res.json(lot) : res.status(404).json({ message: 'Parking lot not found' })
})

app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body
  if (!name || !email || !password) return res.status(400).json({ message: 'Name, email and password are required' })
  if (users.some(user => user.email === email.toLowerCase())) return res.status(409).json({ message: 'Email already registered' })
  const user = { id: `user-${Date.now()}`, name, email: email.toLowerCase(), password: await bcrypt.hash(password, 10), role: 'user' }
  users.push(user)
  const accessToken = jwt.sign({ id: user.id, role: user.role, name: user.name }, accessSecret, { expiresIn: '15m' })
  const refreshToken = jwt.sign({ id: user.id }, refreshSecret, { expiresIn: '7d' })
  res.status(201).json({ user: { id: user.id, name: user.name, email: user.email, role: user.role }, accessToken, refreshToken })
})

app.post('/api/auth/login', async (req, res) => {
  const user = users.find(item => item.email === req.body.email?.toLowerCase())
  if (!user || !(await bcrypt.compare(req.body.password || '', user.password))) return res.status(401).json({ message: 'Invalid email or password' })
  const accessToken = jwt.sign({ id: user.id, role: user.role, name: user.name }, accessSecret, { expiresIn: '15m' })
  const refreshToken = jwt.sign({ id: user.id }, refreshSecret, { expiresIn: '7d' })
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role }, accessToken, refreshToken })
})

app.get('/api/vehicles', auth, (_req, res) => res.json(vehicles))
app.post('/api/vehicles', auth, (req, res) => {
  const vehicle = { id: `v${Date.now()}`, ...req.body }
  vehicles.push(vehicle)
  res.status(201).json(vehicle)
})
app.delete('/api/vehicles/:id', auth, (req, res) => {
  vehicles = vehicles.filter(vehicle => vehicle.id !== req.params.id)
  res.json({ success: true })
})

app.get('/api/bookings', auth, (req, res) => res.json(bookings.filter(item => req.user.role === 'admin' || item.userId === req.user.id)))
app.post('/api/bookings', auth, async (req, res) => {
  const lot = lots.find(item => item.id === req.body.lotId)
  if (!lot) return res.status(404).json({ message: 'Parking lot not found' })
  const code = `PE-${Date.now().toString().slice(-8)}`
  const booking = {
    id: `b${Date.now()}`, code, userId: req.user.id, lotId: lot.id, lotName: lot.name,
    address: lot.address, vehicleId: req.body.vehicleId, duration: Number(req.body.duration || 2),
    type: req.body.type || 'four', amount: lot.price * Number(req.body.duration || 2),
    status: 'confirmed', createdAt: new Date().toISOString()
  }
  booking.qr = await QRCode.toDataURL(code)
  bookings.push(booking)
  lot.available = Math.max(0, lot.available - 1)
  io.emit('availability:update', lots)
  res.status(201).json(booking)
})
app.post('/api/bookings/:id/cancel', auth, (req, res) => {
  const booking = bookings.find(item => item.id === req.params.id)
  if (!booking) return res.status(404).json({ message: 'Booking not found' })
  if (booking.status === 'cancelled') return res.status(400).json({ message: 'Booking already cancelled' })
  const elapsed = Date.now() - new Date(booking.createdAt).getTime()
  if (elapsed > 5 * 60 * 1000) return res.status(400).json({ message: 'Cancellation window has expired' })
  booking.status = 'cancelled'
  const lot = lots.find(item => item.id === booking.lotId)
  if (lot) lot.available++
  io.emit('availability:update', lots)
  res.json(booking)
})
app.post('/api/bookings/:id/extend', auth, (req, res) => {
  const booking = bookings.find(item => item.id === req.params.id)
  if (!booking || booking.status !== 'confirmed') return res.status(404).json({ message: 'Active booking not found' })
  const hours = Number(req.body.hours || 1)
  const lot = lots.find(item => item.id === booking.lotId)
  booking.duration += hours
  booking.amount += (lot?.price || 40) * hours
  res.json(booking)
})
app.post('/api/admin/verify-qr', auth, admin, (req, res) => {
  const booking = bookings.find(item => item.code === req.body.code)
  if (!booking) return res.status(404).json({ message: 'Invalid QR code' })
  booking.status = req.body.action === 'checkout' ? 'completed' : 'active'
  res.json({ success: true, booking })
})
app.get('/api/admin/analytics', auth, admin, (_req, res) => {
  res.json({
    revenue: bookings.reduce((sum, item) => sum + (item.status === 'cancelled' ? 0 : item.amount), 0),
    reservations: bookings.length,
    occupancy: Math.round(lots.reduce((sum, lot) => sum + (lot.total - lot.available), 0) / lots.reduce((sum, lot) => sum + lot.total, 0) * 100),
    lots
  })
})

io.on('connection', socket => {
  socket.emit('availability:update', lots)
})


if (process.env.MONGODB_URI) {
  mongoose.connect(process.env.MONGODB_URI).then(() => console.log('MongoDB connected')).catch(() => console.log('MongoDB unavailable - running in demo mode'))
}

const port = process.env.PORT || 5000
httpServer.listen(port, () => console.log(`ParkEase API running at http://localhost:${port}`))
