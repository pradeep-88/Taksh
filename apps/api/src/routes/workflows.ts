import { Router, Request, Response } from 'express';
import { prisma } from '../index';
import { checkWorkflowLimit } from '../middleware/planLimits';

export const workflowRouter = Router();

// ─── GET /api/workflows ─────────────────────────────────
workflowRouter.get('/', async (req: Request, res: Response) => {
    try {
        const workflows = await prisma.workflow.findMany({
            where: { orgId: req.user!.orgId, status: { not: 'ARCHIVED' } },
            orderBy: { updatedAt: 'desc' },
            include: {
                createdBy: { select: { id: true, name: true, email: true } },
                _count: { select: { runs: true } },
            },
        });
        res.json(workflows);
    } catch (err) {
        console.error('List workflows error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to list workflows' });
    }
});

// ─── POST /api/workflows ────────────────────────────────
workflowRouter.post('/', checkWorkflowLimit(), async (req: Request, res: Response) => {
    try {
        const { name, description, graph } = req.body;
        const workflow = await prisma.workflow.create({
            data: {
                orgId: req.user!.orgId,
                createdById: req.user!.userId,
                name: name || 'Untitled Workflow',
                description,
                graph: graph || { nodes: [], edges: [] },
            },
        });
        res.status(201).json(workflow);
    } catch (err) {
        console.error('Create workflow error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to create workflow' });
    }
});

// ─── GET /api/workflows/:id ─────────────────────────────
workflowRouter.get('/:id', async (req: Request, res: Response) => {
    try {
        const workflow = await prisma.workflow.findFirst({
            where: { id: req.params.id, orgId: req.user!.orgId },
            include: { createdBy: { select: { id: true, name: true, email: true } } },
        });
        if (!workflow) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
        res.json(workflow);
    } catch (err) {
        console.error('Get workflow error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to get workflow' });
    }
});

// ─── PATCH /api/workflows/:id ───────────────────────────
workflowRouter.patch('/:id', async (req: Request, res: Response) => {
    try {
        const existing = await prisma.workflow.findFirst({
            where: { id: req.params.id, orgId: req.user!.orgId },
        });
        if (!existing) { res.status(404).json({ error: 'NOT_FOUND' }); return; }

        const { name, description, graph, status } = req.body;
        const updateData: Record<string, unknown> = {};
        if (name !== undefined) updateData.name = name;
        if (description !== undefined) updateData.description = description;
        if (status !== undefined) updateData.status = status;

        // If graph changed, create a version snapshot
        if (graph !== undefined) {
            updateData.graph = graph;
            updateData.version = { increment: 1 };
            await prisma.workflowVersion.create({
                data: {
                    workflowId: existing.id,
                    version: existing.version + 1,
                    graph,
                    createdById: req.user!.userId,
                },
            });
        }

        const workflow = await prisma.workflow.update({
            where: { id: req.params.id },
            data: updateData,
        });
        res.json(workflow);
    } catch (err) {
        console.error('Update workflow error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to update workflow' });
    }
});

// ─── DELETE /api/workflows/:id ──────────────────────────
workflowRouter.delete('/:id', async (req: Request, res: Response) => {
    try {
        const existing = await prisma.workflow.findFirst({
            where: { id: req.params.id, orgId: req.user!.orgId },
        });
        if (!existing) { res.status(404).json({ error: 'NOT_FOUND' }); return; }

        await prisma.workflow.update({
            where: { id: req.params.id },
            data: { status: 'ARCHIVED' },
        });
        res.json({ message: 'Workflow archived' });
    } catch (err) {
        console.error('Delete workflow error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to archive workflow' });
    }
});

// ─── GET /api/workflows/:id/versions ────────────────────
workflowRouter.get('/:id/versions', async (req: Request, res: Response) => {
    try {
        const workflow = await prisma.workflow.findFirst({
            where: { id: req.params.id, orgId: req.user!.orgId },
        });
        if (!workflow) { res.status(404).json({ error: 'NOT_FOUND' }); return; }

        const versions = await prisma.workflowVersion.findMany({
            where: { workflowId: req.params.id },
            orderBy: { version: 'desc' },
            include: { createdBy: { select: { id: true, name: true } } },
        });
        res.json(versions);
    } catch (err) {
        console.error('List versions error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to list versions' });
    }
});
