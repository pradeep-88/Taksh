import { Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import { PrismaClient } from '@prisma/client';
import { WorkflowRunner } from './WorkflowRunner';
import { setupWebSocket } from '../ws';

const connection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null });

export function startQueueWorker(db: PrismaClient, io: any): Worker {
    const worker = new Worker(
        'workflow-runs',
        async (job: Job) => {
            const { runId, workflowId, resumeFromNodeId } = job.data;

            const run = await db.run.findUnique({ where: { id: runId } });
            if (!run) throw new Error(`Run ${runId} not found`);

            const workflow = await db.workflow.findUnique({ where: { id: workflowId || run.workflowId } });
            if (!workflow) throw new Error(`Workflow not found for run ${runId}`);

            const runner = new WorkflowRunner(run, workflow, db, io);

            if (job.name === 'resume') {
                await runner.execute(resumeFromNodeId);
            } else {
                await runner.execute();
            }
        },
        { connection, concurrency: 5 }
    );

    worker.on('completed', (job) => {
        console.log(`✅ Job ${job.id} completed`);
    });

    worker.on('failed', (job, err) => {
        console.error(`❌ Job ${job?.id} failed:`, err.message);
    });

    console.log('🔧 BullMQ Worker started on queue: workflow-runs');
    return worker;
}
