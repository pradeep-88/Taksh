'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

interface StepState {
    status: 'started' | 'completed' | 'failed' | 'awaiting_human';
    output?: unknown;
    error?: string;
}

interface RunStreamState {
    [nodeId: string]: StepState;
}

export function useRunStream(runId: string | null) {
    const [nodeStates, setNodeStates] = useState<RunStreamState>({});
    const [runStatus, setRunStatus] = useState<string | null>(null);
    const socketRef = useRef<Socket | null>(null);

    const connect = useCallback(() => {
        if (!runId) return;

        const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
        if (!token) return;

        const socket = io(process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000', {
            auth: { token },
        });

        socket.on('connect', () => {
            socket.emit('subscribe:run', runId);
        });

        socket.on('step:started', (data: { runId: string; nodeId: string; nodeType: string }) => {
            if (data.runId !== runId) return;
            setNodeStates((prev) => ({ ...prev, [data.nodeId]: { status: 'started' } }));
        });

        socket.on('step:completed', (data: { runId: string; nodeId: string; output: unknown }) => {
            if (data.runId !== runId) return;
            setNodeStates((prev) => ({ ...prev, [data.nodeId]: { status: 'completed', output: data.output } }));
        });

        socket.on('step:failed', (data: { runId: string; nodeId: string; error: string }) => {
            if (data.runId !== runId) return;
            setNodeStates((prev) => ({ ...prev, [data.nodeId]: { status: 'failed', error: data.error } }));
        });

        socket.on('run:paused', (data: { runId: string; pausedAtNodeId: string }) => {
            if (data.runId !== runId) return;
            setRunStatus('PAUSED');
            setNodeStates((prev) => ({ ...prev, [data.pausedAtNodeId]: { status: 'awaiting_human' } }));
        });

        socket.on('run:completed', (data: { runId: string }) => {
            if (data.runId !== runId) return;
            setRunStatus('COMPLETED');
        });

        socket.on('run:failed', (data: { runId: string; error: string }) => {
            if (data.runId !== runId) return;
            setRunStatus('FAILED');
        });

        socketRef.current = socket;
    }, [runId]);

    useEffect(() => {
        connect();
        return () => {
            if (socketRef.current) {
                socketRef.current.disconnect();
                socketRef.current = null;
            }
        };
    }, [connect]);

    const reset = useCallback(() => {
        setNodeStates({});
        setRunStatus(null);
    }, []);

    return { nodeStates, runStatus, reset };
}
