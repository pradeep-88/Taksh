import type { Config } from 'tailwindcss';

const config: Config = {
    content: [
        './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
        './src/components/**/*.{js,ts,jsx,tsx,mdx}',
        './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    ],
    theme: {
        extend: {
            colors: {
                background: '#0F0F13',
                surface: '#16161D',
                card: '#1C1C26',
                primary: '#6C47FF',
                accent: '#00D4AA',
                success: '#22C55E',
                warning: '#F59E0B',
                danger: '#EF4444',
                text: '#F1F0FF',
                muted: '#9B99B8',
                border: '#2A2A3A',
            },
            fontFamily: {
                sans: ['Inter', 'system-ui', 'sans-serif'],
            },
            keyframes: {
                pulse_border: {
                    '0%, 100%': { borderColor: '#6C47FF' },
                    '50%': { borderColor: '#9B7BFF' },
                },
                shimmer: {
                    '0%': { backgroundPosition: '-200% 0' },
                    '100%': { backgroundPosition: '200% 0' },
                },
            },
            animation: {
                'pulse-border': 'pulse_border 1.5s ease-in-out infinite',
                shimmer: 'shimmer 2s ease-in-out infinite',
            },
        },
    },
    plugins: [],
};

export default config;
