import { Router, Request, Response } from 'express';
import { prisma } from '../index';

export const usageRouter = Router();

// ─── GET /api/usage ─────────────────────────────────────
usageRouter.get('/', async (req: Request, res: Response) => {
    try {
        const orgId = req.user!.orgId;
        const startOfMonth = new Date();
        startOfMonth.setDate(1);
        startOfMonth.setHours(0, 0, 0, 0);

        const [workflowCount, runCount, successCount, pendingReviews, totalTokens] = await Promise.all([
            prisma.workflow.count({ where: { orgId, status: { not: 'ARCHIVED' } } }),
            prisma.run.count({ where: { workflow: { orgId }, createdAt: { gte: startOfMonth } } }),
            prisma.run.count({ where: { workflow: { orgId }, status: 'COMPLETED', createdAt: { gte: startOfMonth } } }),
            prisma.humanReview.count({ where: { run: { workflow: { orgId } }, status: 'PENDING' } }),
            prisma.stepExecution.aggregate({
                where: { run: { workflow: { orgId } }, createdAt: { gte: startOfMonth }, llmTokensUsed: { not: null } },
                _sum: { llmTokensUsed: true },
            }),
        ]);

        res.json({
            workflows: workflowCount,
            runsThisMonth: runCount,
            successRate: runCount > 0 ? Math.round((successCount / runCount) * 100) : 0,
            pendingReviews,
            tokensThisMonth: totalTokens._sum.llmTokensUsed || 0,
        });
    } catch (err) {
        console.error('Usage error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to get usage' });
    }
});
