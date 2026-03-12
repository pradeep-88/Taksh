import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { PrismaClient } from '@prisma/client';
import { setupWebSocket } from './ws';
import { authRouter } from './routes/auth';
import { workflowRouter } from './routes/workflows';
import { runRouter } from './routes/runs';
import { reviewRouter } from './routes/reviews';
import { integrationRouter } from './routes/integrations';
import { teamRouter } from './routes/team';
import { webhookRouter } from './routes/webhooks';
import { usageRouter } from './routes/usage';
import { authMiddleware } from './middleware/auth';

dotenv.config({ path: '../../.env' });

export const prisma = new PrismaClient();

const app = express();
const httpServer = createServer(app);

// ─── Global Middleware ──────────────────────────────────
app.use(cors({ origin: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000', credentials: true }));
app.use(express.json({ limit: '10mb' }));

// ─── Health Check ───────────────────────────────────────
app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── Public Routes ──────────────────────────────────────
app.use('/api/auth', authRouter);
app.use('/api/webhooks', webhookRouter);

// ─── Protected Routes ───────────────────────────────────
app.use('/api/workflows', authMiddleware, workflowRouter);
app.use('/api/runs', authMiddleware, runRouter);
app.use('/api/reviews', authMiddleware, reviewRouter);
app.use('/api/integrations', authMiddleware, integrationRouter);
app.use('/api/team', authMiddleware, teamRouter);
app.use('/api/usage', authMiddleware, usageRouter);

// ─── WebSocket ──────────────────────────────────────────
export const io = setupWebSocket(httpServer);

// ─── Start Server ───────────────────────────────────────
const PORT = process.env.PORT || 4000;
httpServer.listen(PORT, () => {
    console.log(`🚀 FlowMind API running on http://localhost:${PORT}`);
});

export default app;
