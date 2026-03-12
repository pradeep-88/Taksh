import { Router, Request, Response } from 'express';
import { prisma } from '../index';

export const teamRouter = Router();

// ─── GET /api/team/members ──────────────────────────────
teamRouter.get('/members', async (req: Request, res: Response) => {
    try {
        const members = await prisma.user.findMany({
            where: { orgId: req.user!.orgId },
            select: { id: true, email: true, name: true, role: true, createdAt: true },
            orderBy: { createdAt: 'asc' },
        });
        res.json(members);
    } catch (err) {
        console.error('List members error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to list members' });
    }
});

// ─── POST /api/team/invite ──────────────────────────────
teamRouter.post('/invite', async (req: Request, res: Response) => {
    try {
        if (req.user!.role !== 'OWNER') {
            res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners can invite members' });
            return;
        }
        const { email, role } = req.body;
        if (!email) { res.status(400).json({ error: 'VALIDATION', message: 'Email required' }); return; }

        // In production: send email invite with a token link
        // For now, placeholder response
        res.status(201).json({ message: `Invite sent to ${email}`, role: role || 'MEMBER' });
    } catch (err) {
        console.error('Invite error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to send invite' });
    }
});

// ─── PATCH /api/team/members/:id ────────────────────────
teamRouter.patch('/members/:id', async (req: Request, res: Response) => {
    try {
        if (req.user!.role !== 'OWNER') {
            res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners can change roles' });
            return;
        }
        const { role } = req.body;
        if (!['OWNER', 'MEMBER', 'VIEWER'].includes(role)) {
            res.status(400).json({ error: 'VALIDATION', message: 'Invalid role' });
            return;
        }

        const member = await prisma.user.findFirst({
            where: { id: req.params.id, orgId: req.user!.orgId },
        });
        if (!member) { res.status(404).json({ error: 'NOT_FOUND' }); return; }

        const updated = await prisma.user.update({
            where: { id: req.params.id },
            data: { role },
            select: { id: true, email: true, name: true, role: true },
        });
        res.json(updated);
    } catch (err) {
        console.error('Change role error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to change role' });
    }
});

// ─── DELETE /api/team/members/:id ───────────────────────
teamRouter.delete('/members/:id', async (req: Request, res: Response) => {
    try {
        if (req.user!.role !== 'OWNER') {
            res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners can remove members' });
            return;
        }
        if (req.params.id === req.user!.userId) {
            res.status(400).json({ error: 'VALIDATION', message: 'Cannot remove yourself' });
            return;
        }

        const member = await prisma.user.findFirst({
            where: { id: req.params.id, orgId: req.user!.orgId },
        });
        if (!member) { res.status(404).json({ error: 'NOT_FOUND' }); return; }

        await prisma.user.delete({ where: { id: req.params.id } });
        res.json({ message: 'Member removed' });
    } catch (err) {
        console.error('Remove member error:', err);
        res.status(500).json({ error: 'INTERNAL', message: 'Failed to remove member' });
    }
});
