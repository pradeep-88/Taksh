import { Router, Request, Response } from 'express';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { prisma } from '../index';

const connection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null });
const workflowQueue = new Queue('workflow-runs', { connection });

export const reviewRouter = Router();

// ─── GET /api/reviews ───────────────────────────────────
reviewRouter.get('/', async (req: Request, res: Response) => {
    try {
        const { status } = req.query;
        const where: Record<string, unknown> = { run: { workflow: { orgId: req.user!.orgId } } };
        if (status) where.status = status;

        const reviews = await prisma.humanReview.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            include: {
                stepExecution: { select: { nodeId: true, nodeType: true } },
                run: { select: { id: true, workflow: { select: { id: true, name: true } } } },
                assignedTo: { select: { id: true, name: true } },
            },
        });
        res.json(reviews);
    } catch (err) {
        console.error('List reviews error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to list reviews' });
    }
});

// ─── GET /api/reviews/:id ───────────────────────────────
reviewRouter.get('/:id', async (req: Request, res: Response) => {
    try {
        const review = await prisma.humanReview.findFirst({
            where: { id: req.params.id, run: { workflow: { orgId: req.user!.orgId } } },
            include: {
                stepExecution: true,
                run: { include: { workflow: { select: { id: true, name: true } } } },
                assignedTo: { select: { id: true, name: true, email: true } },
            },
        });
        if (!review) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
        res.json(review);
    } catch (err) {
        console.error('Get review error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to get review' });
    }
});

// ─── POST /api/reviews/:id/approve ──────────────────────
reviewRouter.post('/:id/approve', async (req: Request, res: Response) => {
    try {
        const review = await prisma.humanReview.findFirst({
            where: { id: req.params.id, run: { workflow: { orgId: req.user!.orgId } }, status: 'PENDING' },
            include: { stepExecution: true },
        });
        if (!review) { res.status(404).json({ error: 'NOT_FOUND' }); return; }

        await prisma.humanReview.update({
            where: { id: req.params.id },
            data: { status: 'APPROVED', decision: 'approved', reviewedAt: new Date() },
        });

        await prisma.stepExecution.update({
            where: { id: review.stepExecutionId },
            data: { status: 'COMPLETED', completedAt: new Date() },
        });

        // Resume the run
        await workflowQueue.add('resume', {
            runId: review.runId,
            resumeFromNodeId: review.stepExecution.nodeId,
            reviewOutput: review.stepExecution.inputData,
        });

        await prisma.run.update({
            where: { id: review.runId },
            data: { status: 'RUNNING' },
        });

        res.json({ message: 'Review approved, run resuming' });
    } catch (err) {
        console.error('Approve review error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to approve review' });
    }
});

// ─── POST /api/reviews/:id/reject ───────────────────────
reviewRouter.post('/:id/reject', async (req: Request, res: Response) => {
    try {
        const { reason } = req.body;
        const review = await prisma.humanReview.findFirst({
            where: { id: req.params.id, run: { workflow: { orgId: req.user!.orgId } }, status: 'PENDING' },
        });
        if (!review) { res.status(404).json({ error: 'NOT_FOUND' }); return; }

        await prisma.humanReview.update({
            where: { id: req.params.id },
            data: { status: 'REJECTED', decision: 'rejected', note: reason || null, reviewedAt: new Date() },
        });

        await prisma.stepExecution.update({
            where: { id: review.stepExecutionId },
            data: { status: 'FAILED', errorMessage: `Rejected: ${reason || 'No reason given'}`, completedAt: new Date() },
        });

        await prisma.run.update({
            where: { id: review.runId },
            data: { status: 'FAILED', errorMessage: 'Rejected by reviewer', completedAt: new Date() },
        });

        res.json({ message: 'Review rejected, run failed' });
    } catch (err) {
        console.error('Reject review error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to reject review' });
    }
});

// ─── POST /api/reviews/:id/modify ───────────────────────
reviewRouter.post('/:id/modify', async (req: Request, res: Response) => {
    try {
        const { modifiedOutput, note } = req.body;
        const review = await prisma.humanReview.findFirst({
            where: { id: req.params.id, run: { workflow: { orgId: req.user!.orgId } }, status: 'PENDING' },
            include: { stepExecution: true },
        });
        if (!review) { res.status(404).json({ error: 'NOT_FOUND' }); return; }

        await prisma.humanReview.update({
            where: { id: req.params.id },
            data: { status: 'MODIFIED', modifiedOutput, note, decision: 'modified', reviewedAt: new Date() },
        });

        await prisma.stepExecution.update({
            where: { id: review.stepExecutionId },
            data: { status: 'COMPLETED', outputData: modifiedOutput, completedAt: new Date() },
        });

        // Resume with modified output
        await workflowQueue.add('resume', {
            runId: review.runId,
            resumeFromNodeId: review.stepExecution.nodeId,
            reviewOutput: modifiedOutput,
        });

        await prisma.run.update({
            where: { id: review.runId },
            data: { status: 'RUNNING' },
        });

        res.json({ message: 'Review modified, run resuming with updated output' });
    } catch (err) {
        console.error('Modify review error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to modify review' });
    }
});
