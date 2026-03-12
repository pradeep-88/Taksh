import { Router, Request, Response } from 'express';
import { prisma } from '../index';
import { encrypt } from '../utils/crypto';

export const integrationRouter = Router();

// ─── GET /api/integrations ──────────────────────────────
integrationRouter.get('/', async (req: Request, res: Response) => {
    try {
        const integrations = await prisma.integration.findMany({
            where: { orgId: req.user!.orgId },
            select: { id: true, type: true, label: true, isActive: true, createdAt: true },
        });
        res.json(integrations);
    } catch (err) {
        console.error('List integrations error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to list integrations' });
    }
});

// ─── POST /api/integrations ─────────────────────────────
integrationRouter.post('/', async (req: Request, res: Response) => {
    try {
        const { type, label, credentials } = req.body;
        if (!type || !label || !credentials) {
            res.status(400).json({ error: 'VALIDATION', message: 'type, label, and credentials required' });
            return;
        }

        const encryptedCreds = encrypt(JSON.stringify(credentials));
        const integration = await prisma.integration.create({
            data: { orgId: req.user!.orgId, type, label, credentials: encryptedCreds },
        });

        res.status(201).json({ id: integration.id, type, label, isActive: true, createdAt: integration.createdAt });
    } catch (err) {
        console.error('Create integration error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to create integration' });
    }
});

// ─── DELETE /api/integrations/:id ───────────────────────
integrationRouter.delete('/:id', async (req: Request, res: Response) => {
    try {
        const integration = await prisma.integration.findFirst({
            where: { id: req.params.id, orgId: req.user!.orgId },
        });
        if (!integration) { res.status(404).json({ error: 'NOT_FOUND' }); return; }

        await prisma.integration.delete({ where: { id: req.params.id } });
        res.json({ message: 'Integration deleted' });
    } catch (err) {
        console.error('Delete integration error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to delete integration' });
    }
});
