import 'dotenv/config';
import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Server as SocketIOServer } from 'socket.io';
import authRoutes from './routes/auth';
import { createBranchRouter } from './routes/branch';
import { createAdminRouter } from './routes/admin';
import { startCleanupCron } from './jobs/cleanup';

const app = express();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  },
});

app.use(helmet());
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || '*',
  })
);
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/branch', createBranchRouter(io));
app.use('/api/admin', createAdminRouter(io));

// Global error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[API Error]:', err);
  if (err?.code === 'P2002') {
    res.status(409).json({ error: 'Record already exists (duplicate value)' });
    return;
  }
  if (err?.code === 'P2025') {
    res.status(404).json({ error: 'Record not found' });
    return;
  }
  res.status(500).json({ error: err?.message || 'Internal server error' });
});

io.on('connection', (socket) => {
  console.log(`[Socket.IO] Client connected: ${socket.id}`);
  socket.on('disconnect', () => {
    console.log(`[Socket.IO] Client disconnected: ${socket.id}`);
  });
});

startCleanupCron();

const PORT = Number(process.env.PORT || 4000);
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Shawarma Backend API running on port ${PORT}`);
});
