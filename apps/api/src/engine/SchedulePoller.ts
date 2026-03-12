import { PrismaClient } from '@prisma/client';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null });
const workflowQueue = new Queue('workflow-runs', { connection });

export function startSchedulePoller(db: PrismaClient): NodeJS.Timeout {
    const interval = setInterval(async () => {
        try {
            const now = new Date();
            const dueSchedules = await db.schedule.findMany({
                where: { isActive: true, nextRunAt: { lte: now } },
                include: { workflow: true },
            });

            for (const schedule of dueSchedules) {
                const run = await db.run.create({
                    data: {
                        workflowId: schedule.workflowId,
                        triggerType: 'SCHEDULE',
                    },
                });

                await workflowQueue.add('execute', { runId: run.id, workflowId: schedule.workflowId });

                // Update schedule timestamps
                const nextRunAt = calculateNextRun(schedule.cronExpr, schedule.timezone);
                await db.schedule.update({
                    where: { id: schedule.id },
                    data: { lastRunAt: now, nextRunAt },
                });

                console.log(`⏰ Scheduled run ${run.id} for workflow ${schedule.workflow.name}`);
            }
        } catch (err) {
            console.error('Schedule poller error:', err);
        }
    }, 60_000); // Every 60 seconds

    console.log('⏰ Schedule poller started (60s interval)');
    return interval;
}

function calculateNextRun(cronExpr: string, _timezone: string): Date {
    // Simplified: add 24 hours for daily schedules
    // In production, use a cron parser like 'cron-parser'
    const next = new Date();
    next.setHours(next.getHours() + 24);
    return next;
}
