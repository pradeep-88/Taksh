import { Request, Response, NextFunction } from 'express';
import { prisma } from '../index';
import { PLAN_LIMITS, Plan } from '@flowmind/shared';

export function checkWorkflowLimit() {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        const orgId = req.user!.orgId;
        const org = await prisma.organization.findUnique({ where: { id: orgId } });
        if (!org) { res.status(404).json({ error: 'ORG_NOT_FOUND' }); return; }

        const limits = PLAN_LIMITS[org.plan as Plan];
        const count = await prisma.workflow.count({ where: { orgId, status: { not: 'ARCHIVED' } } });

        if (count >= limits.workflows) {
            res.status(402).json({
                error: 'LIMIT_EXCEEDED',
                message: 'Workflow limit reached for your plan',
                current: count,
                max: limits.workflows,
                plan: org.plan,
            });
            return;
        }
        next();
    };
}

export function checkRunLimit() {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        const orgId = req.user!.orgId;
        const org = await prisma.organization.findUnique({ where: { id: orgId } });
        if (!org) { res.status(404).json({ error: 'ORG_NOT_FOUND' }); return; }

        const limits = PLAN_LIMITS[org.plan as Plan];
        const startOfMonth = new Date();
        startOfMonth.setDate(1);
        startOfMonth.setHours(0, 0, 0, 0);

        const count = await prisma.run.count({
            where: {
                workflow: { orgId },
                createdAt: { gte: startOfMonth },
            },
        });

        if (count >= limits.runsPerMonth) {
            res.status(402).json({
                error: 'LIMIT_EXCEEDED',
                message: 'Monthly run limit reached for your plan',
                current: count,
                max: limits.runsPerMonth,
                plan: org.plan,
            });
            return;
        }
        next();
    };
}
