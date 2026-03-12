import { Router, Request, Response } from 'express';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { prisma } from '../index';
import { checkRunLimit } from '../middleware/planLimits';

const connection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null });
export const workflowQueue = new Queue('workflow-runs', { connection });

export const runRouter = Router();

// ─── GET /api/runs ──────────────────────────────────────
runRouter.get('/', async (req: Request, res: Response) => {
    try {
        const { workflowId, status, page = '1', limit = '20' } = req.query;
        const where: Record<string, unknown> = { workflow: { orgId: req.user!.orgId } };
        if (workflowId) where.workflowId = workflowId;
        if (status) where.status = status;

        const [runs, total] = await Promise.all([
            prisma.run.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip: (Number(page) - 1) * Number(limit),
                take: Number(limit),
                include: {
                    workflow: { select: { id: true, name: true } },
                    triggeredBy: { select: { id: true, name: true } },
                },
            }),
            prisma.run.count({ where }),
        ]);

        res.json({ data: runs, total, page: Number(page), limit: Number(limit) });
    } catch (err) {
        console.error('List runs error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to list runs' });
    }
});

// ─── POST /api/runs ─────────────────────────────────────
runRouter.post('/', checkRunLimit(), async (req: Request, res: Response) => {
    try {
        const { workflowId, inputData } = req.body;
        const workflow = await prisma.workflow.findFirst({
            where: { id: workflowId, orgId: req.user!.orgId },
        });
        if (!workflow) { res.status(404).json({ error: 'NOT_FOUND' }); return; }

        const run = await prisma.run.create({
            data: {
                workflowId,
                triggeredById: req.user!.userId,
                triggerType: 'MANUAL',
                inputData,
            },
        });

        await workflowQueue.add('execute', { runId: run.id, workflowId }, { attempts: 1 });
        res.status(201).json(run);
    } catch (err) {
        console.error('Create run error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to create run' });
    }
});

// ─── GET /api/runs/:id ──────────────────────────────────
runRouter.get('/:id', async (req: Request, res: Response) => {
    try {
        const run = await prisma.run.findFirst({
            where: { id: req.params.id, workflow: { orgId: req.user!.orgId } },
            include: {
                workflow: { select: { id: true, name: true } },
                triggeredBy: { select: { id: true, name: true } },
                stepExecutions: { orderBy: { createdAt: 'asc' } },
            },
        });
        if (!run) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
        res.json(run);
    } catch (err) {
        console.error('Get run error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to get run' });
    }
});

// ─── DELETE /api/runs/:id ───────────────────────────────
runRouter.delete('/:id', async (req: Request, res: Response) => {
    try {
        const run = await prisma.run.findFirst({
            where: { id: req.params.id, workflow: { orgId: req.user!.orgId } },
        });
        if (!run) { res.status(404).json({ error: 'NOT_FOUND' }); return; }

        await prisma.run.update({
            where: { id: req.params.id },
            data: { status: 'CANCELLED', completedAt: new Date() },
        });
        res.json({ message: 'Run cancelled' });
    } catch (err) {
        console.error('Cancel run error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to cancel run' });
    }
});
