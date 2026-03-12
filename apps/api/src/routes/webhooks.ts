import { Router, Request, Response } from 'express';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import crypto from 'crypto';
import { prisma } from '../index';

const connection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null });
const workflowQueue = new Queue('workflow-runs', { connection });

export const webhookRouter = Router();

// ─── POST /api/webhooks/:workflowId/:token ──────────────
webhookRouter.post('/:workflowId/:token', async (req: Request, res: Response) => {
    try {
        const { workflowId, token } = req.params;

        const workflow = await prisma.workflow.findUnique({ where: { id: workflowId } });
        if (!workflow) { res.status(404).json({ error: 'NOT_FOUND' }); return; }

        // Validate token: expected token is sha256(workflowId + JWT_SECRET)
        const expectedToken = crypto
            .createHash('sha256')
            .update(workflowId + (process.env.JWT_SECRET || 'dev-secret'))
            .digest('hex')
            .substring(0, 32);

        if (token !== expectedToken) {
            res.status(403).json({ error: 'FORBIDDEN', message: 'Invalid webhook token' });
            return;
        }

        const run = await prisma.run.create({
            data: {
                workflowId,
                triggerType: 'WEBHOOK',
                inputData: req.body || null,
            },
        });

        await workflowQueue.add('execute', { runId: run.id, workflowId });
        res.status(201).json({ runId: run.id, status: 'QUEUED' });
    } catch (err) {
        console.error('Webhook trigger error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Webhook trigger failed' });
    }
});
