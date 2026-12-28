import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../prisma';
import { authenticate, AuthRequest, signToken } from '../middleware/auth';

const router = Router();

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

router.post('/admin/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid credentials format' });
    return;
  }

  const { username, password } = parsed.data;
  const admin = await prisma.adminUser.findUnique({ where: { username } });
  if (!admin || !(await bcrypt.compare(password, admin.passwordHash))) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }

  const token = signToken({
    id: admin.id,
    role: 'admin',
    username: admin.username,
    isHidden: admin.isHidden,
  });

  res.json({
    token,
    user: { id: admin.id, username: admin.username, role: 'admin', isHidden: admin.isHidden },
  });
});

router.post('/branch/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid credentials format' });
    return;
  }

  const { username, password } = parsed.data;
  const branch = await prisma.branch.findUnique({ where: { username } });
  if (!branch || !branch.isActive || !(await bcrypt.compare(password, branch.passwordHash))) {
    res.status(401).json({ error: 'Invalid branch credentials or branch disabled' });
    return;
  }

  const token = signToken({
    id: branch.id,
    role: 'branch',
    username: branch.username,
    branchName: branch.name,
  });

  res.json({
    token,
    branch: {
      id: branch.id,
      name: branch.name,
      username: branch.username,
      role: 'branch',
    },
  });
});

router.get('/me', authenticate, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

export default router;
