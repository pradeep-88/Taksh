import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import rateLimit from 'express-rate-limit';
import { prisma } from '../index';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { authMiddleware } from '../middleware/auth';

export const authRouter = Router();

// Rate limit: 10 req/min on auth endpoints
const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'RATE_LIMITED', message: 'Too many requests, please try again later' },
});
authRouter.use(authLimiter);

// ─── POST /api/auth/signup ──────────────────────────────
authRouter.post('/signup', async (req: Request, res: Response) => {
    try {
        const { name, email, password, orgName } = req.body;
        if (!name || !email || !password || !orgName) {
            res.status(400).json({ error: 'VALIDATION', message: 'All fields required' });
            return;
        }

        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) {
            res.status(409).json({ error: 'CONFLICT', message: 'Email already in use' });
            return;
        }

        const passwordHash = await bcrypt.hash(password, 12);
        const slug = orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

        const org = await prisma.organization.create({ data: { name: orgName, slug: `${slug}-${Date.now().toString(36)}` } });
        const user = await prisma.user.create({
            data: { email, passwordHash, name, orgId: org.id, role: 'OWNER' },
        });

        const payload = { userId: user.id, orgId: org.id, role: user.role };
        const accessToken = signAccessToken(payload);
        const refreshToken = signRefreshToken(payload);

        res.status(201).json({ accessToken, refreshToken, user: { id: user.id, email, name, role: user.role, orgId: org.id } });
    } catch (err) {
        console.error('Signup error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to create account' });
    }
});

// ─── POST /api/auth/login ───────────────────────────────
authRouter.post('/login', async (req: Request, res: Response) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            res.status(400).json({ error: 'VALIDATION', message: 'Email and password required' });
            return;
        }

        const user = await prisma.user.findUnique({ where: { email }, include: { org: true } });
        if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
            res.status(401).json({ error: 'UNAUTHORIZED', message: 'Invalid credentials' });
            return;
        }

        const payload = { userId: user.id, orgId: user.orgId, role: user.role };
        const accessToken = signAccessToken(payload);
        const refreshToken = signRefreshToken(payload);

        res.json({ accessToken, refreshToken, user: { id: user.id, email: user.email, name: user.name, role: user.role, orgId: user.orgId } });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Login failed' });
    }
});

// ─── POST /api/auth/refresh ─────────────────────────────
authRouter.post('/refresh', async (req: Request, res: Response) => {
    try {
        const { refreshToken } = req.body;
        if (!refreshToken) { res.status(400).json({ error: 'VALIDATION', message: 'Refresh token required' }); return; }

        const payload = verifyRefreshToken(refreshToken);
        const accessToken = signAccessToken({ userId: payload.userId, orgId: payload.orgId, role: payload.role });
        res.json({ accessToken });
    } catch {
        res.status(401).json({ error: 'UNAUTHORIZED', message: 'Invalid refresh token' });
    }
});

// ─── POST /api/auth/logout ──────────────────────────────
authRouter.post('/logout', (_req: Request, res: Response) => {
    // In production: add refresh token to Redis blacklist
    res.json({ message: 'Logged out' });
});

// ─── GET /api/auth/me ───────────────────────────────────
authRouter.get('/me', authMiddleware, async (req: Request, res: Response) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user!.userId },
            include: { org: true },
        });
        if (!user) { res.status(404).json({ error: 'NOT_FOUND', message: 'User not found' }); return; }

        res.json({
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            org: { id: user.org.id, name: user.org.name, slug: user.org.slug, plan: user.org.plan },
        });
    } catch (err) {
        console.error('Me error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to fetch user' });
    }
});
