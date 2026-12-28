import 'dotenv/config';
import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import authRoutes from './routes/auth';
import { createBranchRouter } from './routes/branch';
import { createAdminRouter } from './routes/admin';
import { startCleanupCron } from './jobs/cleanup';
import { AuthPayload, AuthRequest, JWT_SECRET } from './middleware/auth';

const app = express();
app.set('trust proxy', 1);

const server = http.createServer(app);
const corsOrigin = process.env.CORS_ORIGIN || '*';

const io = new SocketIOServer(server, {
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  },
});

// Authenticate Socket.IO connections (Admin only)
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token || typeof token !== 'string') {
    next(new Error('Unauthorized: Missing token'));
    return;
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
    if (decoded.role !== 'admin') {
      next(new Error('Forbidden: Admin access required'));
      return;
    }
    (socket as any).user = decoded;
    next();
  } catch {
    next(new Error('Unauthorized: Invalid token'));
  }
});

app.use(helmet());
app.use(
  cors({
    origin: corsOrigin,
  })
);
app.use(express.json({ limit: '2mb' }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // max 20 attempts per 15 min per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts, please try again later.' },
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/branch', createBranchRouter(io));
app.use('/api/admin', createAdminRouter(io));

// Global error handler with structured logging and safe client response
app.use((err: any, req: AuthRequest, res: express.Response, _next: express.NextFunction) => {
  console.error(
    JSON.stringify({
      level: 'error',
      timestamp: new Date().toISOString(),
      method: req.method,
      path: req.originalUrl,
      userId: req.user?.id || null,
      role: req.user?.role || null,
      code: err?.code || null,
      message: err?.message || 'Unknown error',
      stack: err?.stack || null,
    })
  );

  if (err?.code === 'P2002') {
    res.status(409).json({ error: 'Record already exists (duplicate value)' });
    return;
  }
  if (err?.code === 'P2025') {
    res.status(404).json({ error: 'Record not found' });
    return;
  }
  res.status(500).json({ error: 'Internal server error' });
});

io.on('connection', (socket) => {
  const user = (socket as any).user as AuthPayload | undefined;
  console.log(`[Socket.IO] Admin connected: ${user?.username || socket.id}`);
  socket.on('disconnect', () => {
    console.log(`[Socket.IO] Admin disconnected: ${user?.username || socket.id}`);
  });
});

startCleanupCron();

const PORT = Number(process.env.PORT || 4000);
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Shawarma Backend API running on port ${PORT}`);
});
