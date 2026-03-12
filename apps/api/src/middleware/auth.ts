import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, TokenPayload } from '../utils/jwt';

declare global {
    namespace Express {
        interface Request {
            user?: TokenPayload;
        }
    }
}

export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        res.status(401).json({ error: 'UNAUTHORIZED', message: 'Missing or invalid authorization header' });
        return;
    }

    try {
        const token = authHeader.split(' ')[1];
        req.user = verifyAccessToken(token);
        next();
    } catch {
        res.status(401).json({ error: 'UNAUTHORIZED', message: 'Invalid or expired token' });
    }
}
