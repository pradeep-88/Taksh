import type { Metadata } from 'next';
import { Toaster } from 'react-hot-toast';
import './globals.css';

export const metadata: Metadata = {
    title: 'FlowMind — AI Agent Orchestration Platform',
    description: 'Visually design, deploy, and monitor multi-step AI agent workflows with full observability and human-in-the-loop controls.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en">
            <body className="min-h-screen bg-background text-text">
                {children}
                <Toaster
                    position="top-right"
                    toastOptions={{
                        style: { background: '#1C1C26', color: '#F1F0FF', border: '1px solid #2A2A3A' },
                        success: { iconTheme: { primary: '#22C55E', secondary: '#1C1C26' } },
                        error: { iconTheme: { primary: '#EF4444', secondary: '#1C1C26' } },
                    }}
                />
            </body>
        </html>
    );
}
