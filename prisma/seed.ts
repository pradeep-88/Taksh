import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
    console.log('🌱 Seeding database...');

    // ─── 1. Demo Organization ──────────────────────────────
    const org = await prisma.organization.upsert({
        where: { slug: 'acme-corp' },
        update: {},
        create: {
            name: 'Acme Corp',
            slug: 'acme-corp',
            plan: 'FREE',
        },
    });
    console.log(`  ✓ Organization: ${org.name} (${org.id})`);

    // ─── 2. Demo User ─────────────────────────────────────
    const passwordHash = await bcrypt.hash('demo1234', 12);
    const user = await prisma.user.upsert({
        where: { email: 'demo@acme.com' },
        update: {},
        create: {
            email: 'demo@acme.com',
            passwordHash,
            name: 'Demo User',
            orgId: org.id,
            role: 'OWNER',
        },
    });
    console.log(`  ✓ User: ${user.email} (${user.id})`);

    // ─── 3. Template Workflows ────────────────────────────

    // Template 1: Lead Enrichment Agent
    await prisma.workflow.upsert({
        where: { id: 'tmpl-lead-enrichment' },
        update: {},
        create: {
            id: 'tmpl-lead-enrichment',
            orgId: org.id,
            createdById: user.id,
            name: 'Lead Enrichment Agent',
            description: 'Receive a lead via webhook, enrich their profile, draft an outreach email, get human approval, then send.',
            status: 'DRAFT',
            graph: {
                nodes: [
                    { id: 'n1', type: 'webhook_trigger', position: { x: 100, y: 200 }, data: { type: 'webhook_trigger', label: 'Webhook Trigger' } },
                    { id: 'n2', type: 'http_request', position: { x: 350, y: 200 }, data: { type: 'http_request', label: 'LinkedIn Lookup', method: 'GET', url: 'https://api.example.com/linkedin/{{lead.email}}' } },
                    { id: 'n3', type: 'llm_call', position: { x: 600, y: 200 }, data: { type: 'llm_call', label: 'Draft Outreach', model: 'claude-sonnet-4-20250514', promptTemplate: 'Write a personalized outreach email for {{lead.name}} who works at {{lead.company}}.', maxTokens: 500 } },
                    { id: 'n4', type: 'human_review', position: { x: 850, y: 200 }, data: { type: 'human_review', label: 'Review Email', instructions: 'Review the drafted email before sending.' } },
                    { id: 'n5', type: 'send_email', position: { x: 1100, y: 200 }, data: { type: 'send_email', label: 'Send Email', to: '{{lead.email}}', subject: 'Connecting with you' } },
                ],
                edges: [
                    { id: 'e1', source: 'n1', target: 'n2' },
                    { id: 'e2', source: 'n2', target: 'n3' },
                    { id: 'e3', source: 'n3', target: 'n4' },
                    { id: 'e4', source: 'n4', target: 'n5' },
                ],
            },
        },
    });

    // Template 2: Content Summarizer
    await prisma.workflow.upsert({
        where: { id: 'tmpl-content-summarizer' },
        update: {},
        create: {
            id: 'tmpl-content-summarizer',
            orgId: org.id,
            createdById: user.id,
            name: 'Content Summarizer',
            description: 'Fetch a URL, summarize its content to 3 bullet points using AI, then post to Slack.',
            status: 'DRAFT',
            graph: {
                nodes: [
                    { id: 'n1', type: 'manual_trigger', position: { x: 100, y: 200 }, data: { type: 'manual_trigger', label: 'Manual Trigger' } },
                    { id: 'n2', type: 'http_request', position: { x: 350, y: 200 }, data: { type: 'http_request', label: 'Fetch URL', method: 'GET', url: '{{input.url}}' } },
                    { id: 'n3', type: 'llm_call', position: { x: 600, y: 200 }, data: { type: 'llm_call', label: 'Summarize', model: 'claude-sonnet-4-20250514', promptTemplate: 'Summarize the following content into exactly 3 concise bullet points:\n\n{{fetchResult.body}}', maxTokens: 300 } },
                    { id: 'n4', type: 'post_slack', position: { x: 850, y: 200 }, data: { type: 'post_slack', label: 'Post to Slack', channel: '#summaries' } },
                ],
                edges: [
                    { id: 'e1', source: 'n1', target: 'n2' },
                    { id: 'e2', source: 'n2', target: 'n3' },
                    { id: 'e3', source: 'n3', target: 'n4' },
                ],
            },
        },
    });

    // Template 3: Daily Report Bot
    await prisma.workflow.upsert({
        where: { id: 'tmpl-daily-report' },
        update: {},
        create: {
            id: 'tmpl-daily-report',
            orgId: org.id,
            createdById: user.id,
            name: 'Daily Report Bot',
            description: 'Every weekday at 9 AM, fetch data, generate a formatted report, and email it.',
            status: 'DRAFT',
            graph: {
                nodes: [
                    { id: 'n1', type: 'schedule_trigger', position: { x: 100, y: 200 }, data: { type: 'schedule_trigger', label: 'Schedule (Weekdays 9AM)', cronExpr: '0 9 * * MON-FRI' } },
                    { id: 'n2', type: 'http_request', position: { x: 350, y: 200 }, data: { type: 'http_request', label: 'Fetch Data', method: 'GET', url: 'https://api.example.com/reports/daily' } },
                    { id: 'n3', type: 'llm_call', position: { x: 600, y: 200 }, data: { type: 'llm_call', label: 'Format Report', model: 'claude-sonnet-4-20250514', promptTemplate: 'Format the following data into a clear daily report with sections and highlights:\n\n{{reportData}}', maxTokens: 800 } },
                    { id: 'n4', type: 'send_email', position: { x: 850, y: 200 }, data: { type: 'send_email', label: 'Email Report', to: 'team@acme.com', subject: 'Daily Report — {{date}}' } },
                ],
                edges: [
                    { id: 'e1', source: 'n1', target: 'n2' },
                    { id: 'e2', source: 'n2', target: 'n3' },
                    { id: 'e3', source: 'n3', target: 'n4' },
                ],
            },
        },
    });

    console.log('  ✓ 3 template workflows created');
    console.log('🌱 Seeding complete!\n');
    console.log('  Login with: demo@acme.com / demo1234');
}

main()
    .catch((e) => {
        console.error('❌ Seed failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
