const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const http = require('http');
const connectDB = require('./config/db');
const initSocket = require('./config/socket');

// Load env vars
dotenv.config();

// Connect to database if run directly
if (require.main === module) {
  connectDB();
}

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);

// Allowed CORS Origins
const allowedOrigins = process.env.CLIENT_URL 
  ? process.env.CLIENT_URL.split(',').map(url => url.trim())
  : ['http://localhost:5173', 'http://localhost:5174'];

app.use(express.json());
app.use(cookieParser());

app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));

const mongoose = require('mongoose');

// Health Check Endpoint for monitoring
app.get('/health', (req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  res.status(isDbConnected ? 200 : 503).json({
    status: isDbConnected ? 'ok' : 'degraded',
    database: isDbConnected ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  });
});

// Basic Route
app.get('/', (req, res) => {
  res.send('Multiplayer Quiz API is running...');
});

// Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/quizzes', require('./routes/quizRoutes'));
app.use('/api/rooms', require('./routes/roomRoutes'));
app.use('/api/users', require('./routes/userRoutes'));

// Initialize Socket.io
initSocket(server);

const PORT = process.env.PORT || 5005;

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
  });
}

module.exports = { app, server };
