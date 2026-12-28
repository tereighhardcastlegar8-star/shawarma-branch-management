import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthPayload {
  id: string;
  role: 'admin' | 'branch';
  username: string;
  branchName?: string;
  isHidden?: boolean;
}

export interface AuthRequest extends Request {
  user?: AuthPayload;
}

const envSecret = process.env.JWT_SECRET;
if (process.env.NODE_ENV === 'production' && !envSecret) {
  throw new Error('FATAL: JWT_SECRET environment variable must be set in production');
}
export const JWT_SECRET = envSecret || 'dev-secret-change-in-production';

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
}

export function authenticate(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing token' });
    return;
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden: Admin access required' });
    return;
  }
  next();
}

export function requireBranch(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'branch') {
    res.status(403).json({ error: 'Forbidden: Branch access required' });
    return;
  }
  next();
}
