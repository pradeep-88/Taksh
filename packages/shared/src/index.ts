// ─── Enums ──────────────────────────────────────────────
export enum Plan {
    FREE = 'FREE',
    PRO = 'PRO',
    TEAM = 'TEAM',
}

export enum Role {
    OWNER = 'OWNER',
    MEMBER = 'MEMBER',
    VIEWER = 'VIEWER',
}

export enum WorkflowStatus {
    DRAFT = 'DRAFT',
    ACTIVE = 'ACTIVE',
    PAUSED = 'PAUSED',
    ARCHIVED = 'ARCHIVED',
}

export enum TriggerType {
    MANUAL = 'MANUAL',
    SCHEDULE = 'SCHEDULE',
    WEBHOOK = 'WEBHOOK',
    API = 'API',
}

export enum RunStatus {
    QUEUED = 'QUEUED',
    RUNNING = 'RUNNING',
    PAUSED = 'PAUSED',
    COMPLETED = 'COMPLETED',
    FAILED = 'FAILED',
    CANCELLED = 'CANCELLED',
}

export enum StepStatus {
    PENDING = 'PENDING',
    RUNNING = 'RUNNING',
    AWAITING_HUMAN = 'AWAITING_HUMAN',
    COMPLETED = 'COMPLETED',
    FAILED = 'FAILED',
    SKIPPED = 'SKIPPED',
}

export enum ReviewStatus {
    PENDING = 'PENDING',
    APPROVED = 'APPROVED',
    REJECTED = 'REJECTED',
    MODIFIED = 'MODIFIED',
}

// ─── Node Types ─────────────────────────────────────────
export type NodeType =
    | 'manual_trigger'
    | 'webhook_trigger'
    | 'schedule_trigger'
    | 'llm_call'
    | 'http_request'
    | 'send_email'
    | 'post_slack'
    | 'data_transform'
    | 'condition'
    | 'loop'
    | 'delay'
    | 'parallel'
    | 'human_review'
    | 'human_input'
    | 'notification';

// ─── Graph Types ────────────────────────────────────────
export interface GraphNode {
    id: string;
    type: NodeType;
    position: { x: number; y: number };
    data: Record<string, unknown>;
}

export interface GraphEdge {
    id: string;
    source: string;
    target: string;
    sourceHandle?: string;
    targetHandle?: string;
}

export interface WorkflowGraph {
    nodes: GraphNode[];
    edges: GraphEdge[];
}

// ─── WebSocket Events ───────────────────────────────────
export interface StepStartedEvent {
    runId: string;
    nodeId: string;
    nodeType: string;
}

export interface StepCompletedEvent {
    runId: string;
    nodeId: string;
    output: unknown;
}

export interface StepFailedEvent {
    runId: string;
    nodeId: string;
    error: string;
}

export interface RunPausedEvent {
    runId: string;
    pausedAtNodeId: string;
}

export interface RunCompletedEvent {
    runId: string;
    output: unknown;
}

export interface RunFailedEvent {
    runId: string;
    error: string;
}

// ─── Plan Limits ────────────────────────────────────────
export const PLAN_LIMITS = {
    [Plan.FREE]: { workflows: 3, runsPerMonth: 50 },
    [Plan.PRO]: { workflows: 50, runsPerMonth: 5000 },
    [Plan.TEAM]: { workflows: Infinity, runsPerMonth: 50000 },
} as const;

// ─── API Response Types ─────────────────────────────────
export interface ApiError {
    error: string;
    message: string;
    details?: unknown;
}

export interface PaginatedResponse<T> {
    data: T[];
    total: number;
    page: number;
    limit: number;
}

export interface AuthTokens {
    accessToken: string;
    refreshToken: string;
}

export interface LimitExceededError {
    error: 'LIMIT_EXCEEDED';
    current: number;
    max: number;
    plan: Plan;
}
