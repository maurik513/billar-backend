import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import http from 'http';
import { Server } from 'socket.io';

import { initDB } from './db/database.js';

import authRoutes from './routes/auth.js';
import usersRoutes from './routes/users.js';
import tablesRoutes from './routes/tables.js';
import sessionsRoutes from './routes/sessions.js';
import productsRoutes from './routes/products.js';
import salesRoutes from './routes/sales.js';
import cashRoutes from './routes/cash.js';
import reportsRoutes from './routes/reports.js';
import configRoutes from './routes/config.js';
import whitelabelRoutes from './routes/whitelabel.js';

initDB();

const app = express();
const server = http.createServer(app);

const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';

const io = new Server(server, {
  path: '/socket.io',
  cors: { origin: corsOrigin, methods: ['GET', 'POST'] }
});

io.on('connection', (socket) => {
  socket.on('join_dashboard', () => {
    socket.join('dashboard');
  });
});

app.use(cors({ origin: corsOrigin }));
app.use(express.json());

// Attach io to every request
app.use((req, res, next) => {
  req.io = io;
  next();
});

app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/tables', tablesRoutes);
app.use('/api/sessions', sessionsRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/sales', salesRoutes);
app.use('/api/cash', cashRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/config', configRoutes);
app.use('/api/whitelabel', whitelabelRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// Generic error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`🎱 Servidor backend corriendo en http://localhost:${PORT}`);
});
