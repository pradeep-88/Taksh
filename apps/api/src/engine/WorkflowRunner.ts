import { PrismaClient, Run, Workflow, StepExecution } from '@prisma/client';
import { Server } from 'socket.io';

interface NodeData {
    type: string;
    label?: string;
    [key: string]: unknown;
}

interface GraphNode {
    id: string;
    type: string;
    position: { x: number; y: number };
    data: NodeData;
}

interface GraphEdge {
    id: string;
    source: string;
    target: string;
    sourceHandle?: string;
    targetHandle?: string;
}

interface WorkflowGraph {
    nodes: GraphNode[];
    edges: GraphEdge[];
}

interface NodeResult {
    status: 'COMPLETED' | 'AWAITING_HUMAN';
    data?: unknown;
}

export class WorkflowRunner {
    private run: Run;
    private workflow: Workflow;
    private db: PrismaClient;
    private io: Server;
    private context: Map<string, unknown> = new Map();

    constructor(run: Run, workflow: Workflow, db: PrismaClient, io: Server) {
        this.run = run;
        this.workflow = workflow;
        this.db = db;
        this.io = io;
    }

    async execute(resumeFromNodeId?: string): Promise<void> {
        const graph = this.workflow.graph as unknown as WorkflowGraph;

        try {
            // Update run status
            await this.db.run.update({ where: { id: this.run.id }, data: { status: 'RUNNING', startedAt: new Date() } });

            // Get ordered nodes
            const orderedNodeIds = this.topologicalSort(graph);
            let startExecution = !resumeFromNodeId;

            // If resuming, reconstruct context from existing step executions
            if (resumeFromNodeId) {
                const existingSteps = await this.db.stepExecution.findMany({
                    where: { runId: this.run.id, status: 'COMPLETED' },
                });
                for (const step of existingSteps) {
                    if (step.outputData) this.context.set(step.nodeId, step.outputData);
                }
            }

            for (const nodeId of orderedNodeIds) {
                if (!startExecution) {
                    if (nodeId === resumeFromNodeId) {
                        startExecution = true;
                        // Skip the resume node itself (it's already completed)
                        continue;
                    }
                    continue;
                }

                const node = graph.nodes.find((n) => n.id === nodeId);
                if (!node) continue;

                // Create step execution
                const stepExec = await this.db.stepExecution.create({
                    data: { runId: this.run.id, nodeId, nodeType: node.data.type, status: 'RUNNING', startedAt: new Date() },
                });

                this.io.to(`run:${this.run.id}`).emit('step:started', { runId: this.run.id, nodeId, nodeType: node.data.type });

                // Resolve input from upstream nodes
                const input = this.resolveInput(nodeId, graph);

                try {
                    const result = await this.executeNodeWithRetry(node, input, stepExec.id, 3);

                    if (result.status === 'AWAITING_HUMAN') {
                        // Create HumanReview record
                        await this.db.humanReview.create({
                            data: {
                                stepExecutionId: stepExec.id,
                                runId: this.run.id,
                                contextData: { agentProposedAction: input },
                                status: 'PENDING',
                            },
                        });

                        await this.db.stepExecution.update({
                            where: { id: stepExec.id },
                            data: { status: 'AWAITING_HUMAN', inputData: input as any },
                        });

                        await this.db.run.update({ where: { id: this.run.id }, data: { status: 'PAUSED' } });
                        this.io.to(`run:${this.run.id}`).emit('run:paused', { runId: this.run.id, pausedAtNodeId: nodeId });
                        return; // Exit — will be resumed after human review
                    }

                    // Store output
                    this.context.set(nodeId, result.data);
                    await this.db.stepExecution.update({
                        where: { id: stepExec.id },
                        data: { status: 'COMPLETED', outputData: result.data as any, completedAt: new Date() },
                    });

                    this.io.to(`run:${this.run.id}`).emit('step:completed', { runId: this.run.id, nodeId, output: result.data });
                } catch (err: any) {
                    await this.db.stepExecution.update({
                        where: { id: stepExec.id },
                        data: { status: 'FAILED', errorMessage: err.message, completedAt: new Date() },
                    });

                    this.io.to(`run:${this.run.id}`).emit('step:failed', { runId: this.run.id, nodeId, error: err.message });
                    throw err;
                }
            }

            // All steps completed
            const lastNodeId = orderedNodeIds[orderedNodeIds.length - 1];
            const finalOutput = this.context.get(lastNodeId);
            await this.db.run.update({
                where: { id: this.run.id },
                data: { status: 'COMPLETED', outputData: finalOutput as any, completedAt: new Date() },
            });

            this.io.to(`run:${this.run.id}`).emit('run:completed', { runId: this.run.id, output: finalOutput });
        } catch (err: any) {
            await this.db.run.update({
                where: { id: this.run.id },
                data: { status: 'FAILED', errorMessage: err.message, completedAt: new Date() },
            });

            this.io.to(`run:${this.run.id}`).emit('run:failed', { runId: this.run.id, error: err.message });
        }
    }

    private async executeNodeWithRetry(node: GraphNode, input: unknown, stepExecId: string, maxRetries: number): Promise<NodeResult> {
        let lastError: Error | null = null;
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                if (attempt > 0) {
                    await this.db.stepExecution.update({ where: { id: stepExecId }, data: { retryCount: attempt } });
                    // Exponential backoff: 2^n seconds
                    await this.sleep(Math.pow(2, attempt) * 1000);
                }
                return await this.executeNode(node, input, stepExecId);
            } catch (err: any) {
                lastError = err;
                if (attempt === maxRetries) break;
            }
        }
        throw lastError;
    }

    private async executeNode(node: GraphNode, input: unknown, stepExecId: string): Promise<NodeResult> {
        const data = node.data;

        switch (data.type) {
            case 'llm_call': {
                const promptTemplate = data.promptTemplate as string || '';
                const prompt = this.interpolate(promptTemplate, input as Record<string, unknown>);
                const model = data.model as string || 'claude-sonnet-4-20250514';
                const maxTokens = (data.maxTokens as number) || 500;

                // Placeholder: In production, call OpenAI/Anthropic API
                const response = `[LLM Response for model ${model}] Processed prompt: ${prompt.substring(0, 100)}...`;
                const tokensUsed = Math.ceil(prompt.length / 4) + Math.ceil(response.length / 4);

                await this.db.stepExecution.update({
                    where: { id: stepExecId },
                    data: { llmPrompt: prompt, llmResponse: response, llmModel: model, llmTokensUsed: tokensUsed },
                });

                return { status: 'COMPLETED', data: { text: response } };
            }

            case 'http_request': {
                const url = this.interpolate(data.url as string || '', input as Record<string, unknown>);
                const method = (data.method as string || 'GET').toUpperCase();

                try {
                    const fetchOptions: RequestInit = { method, headers: { 'Content-Type': 'application/json' } };
                    if (method !== 'GET' && data.body) {
                        fetchOptions.body = JSON.stringify(data.body);
                    }
                    const resp = await fetch(url, fetchOptions);
                    const responseData = await resp.json().catch(() => ({ statusCode: resp.status }));
                    return { status: 'COMPLETED', data: responseData };
                } catch (err: any) {
                    return { status: 'COMPLETED', data: { error: err.message } };
                }
            }

            case 'human_review':
            case 'human_input':
                return { status: 'AWAITING_HUMAN' };

            case 'condition': {
                const expression = data.condition as string || 'true';
                // Safe evaluate: only check basic truthy/falsy conditions
                let branch = 'true';
                try {
                    const inputObj = input as Record<string, unknown>;
                    const value = this.resolvePath(expression, inputObj);
                    branch = value ? 'true' : 'false';
                } catch {
                    branch = 'false';
                }
                return { status: 'COMPLETED', data: { branch, ...(input as object) } };
            }

            case 'delay': {
                const delayMs = (data.delayMs as number) || 1000;
                await this.sleep(delayMs);
                return { status: 'COMPLETED', data: input };
            }

            case 'send_email': {
                // Placeholder: In production, use Gmail API via integration credentials
                const to = this.interpolate(data.to as string || '', input as Record<string, unknown>);
                const subject = this.interpolate(data.subject as string || '', input as Record<string, unknown>);
                return { status: 'COMPLETED', data: { messageId: `msg_${Date.now()}`, to, subject } };
            }

            case 'post_slack': {
                // Placeholder: In production, use Slack API via integration credentials
                const channel = data.channel as string || '#general';
                return { status: 'COMPLETED', data: { ts: `${Date.now()}`, channel } };
            }

            case 'data_transform': {
                return { status: 'COMPLETED', data: input };
            }

            case 'manual_trigger':
            case 'webhook_trigger':
            case 'schedule_trigger':
                return { status: 'COMPLETED', data: input || {} };

            default:
                return { status: 'COMPLETED', data: input };
        }
    }

    interpolate(template: string, context: Record<string, unknown>): string {
        return template.replace(/\{\{([^}]+)\}\}/g, (_match, path: string) => {
            const value = this.resolvePath(path.trim(), context);
            return value !== undefined ? String(value) : `{{${path.trim()}}}`;
        });
    }

    private resolvePath(path: string, obj: unknown): unknown {
        return path.split('.').reduce((current: any, key) => {
            return current && typeof current === 'object' ? current[key] : undefined;
        }, obj);
    }

    private resolveInput(nodeId: string, graph: WorkflowGraph): unknown {
        const incomingEdges = graph.edges.filter((e) => e.target === nodeId);
        if (incomingEdges.length === 0) {
            return this.run.inputData || {};
        }
        if (incomingEdges.length === 1) {
            return this.context.get(incomingEdges[0].source) || {};
        }
        // Multiple upstream nodes: merge outputs  
        const merged: Record<string, unknown> = {};
        for (const edge of incomingEdges) {
            const output = this.context.get(edge.source);
            if (output && typeof output === 'object') {
                Object.assign(merged, output);
            }
        }
        return merged;
    }

    topologicalSort(graph: WorkflowGraph): string[] {
        const inDegree = new Map<string, number>();
        const adjacency = new Map<string, string[]>();

        for (const node of graph.nodes) {
            inDegree.set(node.id, 0);
            adjacency.set(node.id, []);
        }

        for (const edge of graph.edges) {
            adjacency.get(edge.source)?.push(edge.target);
            inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
        }

        const queue: string[] = [];
        for (const [nodeId, degree] of inDegree) {
            if (degree === 0) queue.push(nodeId);
        }

        const result: string[] = [];
        while (queue.length > 0) {
            const nodeId = queue.shift()!;
            result.push(nodeId);

            for (const neighbor of adjacency.get(nodeId) || []) {
                const newDegree = (inDegree.get(neighbor) || 0) - 1;
                inDegree.set(neighbor, newDegree);
                if (newDegree === 0) queue.push(neighbor);
            }
        }

        if (result.length !== graph.nodes.length) {
            throw new Error('Cycle detected in workflow graph');
        }

        return result;
    }

    private sleep(ms: number): Promise<void> {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
}
