import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { verifyAccessToken } from '../utils/jwt';

export function setupWebSocket(httpServer: HttpServer): Server {
    const io = new Server(httpServer, {
        cors: {
            origin: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000',
            methods: ['GET', 'POST'],
        },
    });

    // ─── Auth Middleware ────────────────────────────────────
    io.use((socket: Socket, next) => {
        const token = socket.handshake.auth.token;
        if (!token) return next(new Error('Authentication required'));

        try {
            const payload = verifyAccessToken(token);
            (socket as any).user = payload;
            next();
        } catch {
            next(new Error('Invalid token'));
        }
    });

    // ─── Connection Handler ────────────────────────────────
    io.on('connection', (socket: Socket) => {
        const user = (socket as any).user;
        console.log(`🔌 Socket connected: ${user.userId}`);

        // Join org room for org-wide updates
        socket.join(`org:${user.orgId}`);

        // Subscribe to specific run updates
        socket.on('subscribe:run', (runId: string) => {
            socket.join(`run:${runId}`);
        });

        socket.on('unsubscribe:run', (runId: string) => {
            socket.leave(`run:${runId}`);
        });

        socket.on('disconnect', () => {
            console.log(`🔌 Socket disconnected: ${user.userId}`);
        });
    });

    return io;
}
