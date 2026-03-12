const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface FetchOptions extends RequestInit {
    token?: string;
}

export async function apiFetch<T = unknown>(path: string, options: FetchOptions = {}): Promise<T> {
    const { token, ...fetchOptions } = options;
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string>),
    };

    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    } else if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('accessToken');
        if (stored) headers['Authorization'] = `Bearer ${stored}`;
    }

    const res = await fetch(`${API_BASE}${path}`, { ...fetchOptions, headers });

    if (!res.ok) {
        const error = await res.json().catch(() => ({ message: res.statusText }));
        throw new Error(error.message || `API error: ${res.status}`);
    }

    return res.json();
}

export const api = {
    auth: {
        signup: (data: { name: string; email: string; password: string; orgName: string }) =>
            apiFetch('/api/auth/signup', { method: 'POST', body: JSON.stringify(data) }),
        login: (data: { email: string; password: string }) =>
            apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify(data) }),
        refresh: (refreshToken: string) =>
            apiFetch('/api/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken }) }),
        me: () => apiFetch('/api/auth/me'),
    },
    workflows: {
        list: () => apiFetch('/api/workflows'),
        create: (data: { name?: string; description?: string }) =>
            apiFetch('/api/workflows', { method: 'POST', body: JSON.stringify(data) }),
        get: (id: string) => apiFetch(`/api/workflows/${id}`),
        update: (id: string, data: Record<string, unknown>) =>
            apiFetch(`/api/workflows/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
        delete: (id: string) => apiFetch(`/api/workflows/${id}`, { method: 'DELETE' }),
        versions: (id: string) => apiFetch(`/api/workflows/${id}/versions`),
    },
    runs: {
        list: (params?: Record<string, string>) => {
            const qs = params ? '?' + new URLSearchParams(params).toString() : '';
            return apiFetch(`/api/runs${qs}`);
        },
        create: (data: { workflowId: string; inputData?: unknown }) =>
            apiFetch('/api/runs', { method: 'POST', body: JSON.stringify(data) }),
        get: (id: string) => apiFetch(`/api/runs/${id}`),
        cancel: (id: string) => apiFetch(`/api/runs/${id}`, { method: 'DELETE' }),
    },
    reviews: {
        list: (params?: Record<string, string>) => {
            const qs = params ? '?' + new URLSearchParams(params).toString() : '';
            return apiFetch(`/api/reviews${qs}`);
        },
        get: (id: string) => apiFetch(`/api/reviews/${id}`),
        approve: (id: string) => apiFetch(`/api/reviews/${id}/approve`, { method: 'POST' }),
        reject: (id: string, reason?: string) =>
            apiFetch(`/api/reviews/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
        modify: (id: string, data: { modifiedOutput: unknown; note?: string }) =>
            apiFetch(`/api/reviews/${id}/modify`, { method: 'POST', body: JSON.stringify(data) }),
    },
    integrations: {
        list: () => apiFetch('/api/integrations'),
        create: (data: { type: string; label: string; credentials: unknown }) =>
            apiFetch('/api/integrations', { method: 'POST', body: JSON.stringify(data) }),
        delete: (id: string) => apiFetch(`/api/integrations/${id}`, { method: 'DELETE' }),
    },
    team: {
        list: () => apiFetch('/api/team/members'),
        invite: (data: { email: string; role?: string }) =>
            apiFetch('/api/team/invite', { method: 'POST', body: JSON.stringify(data) }),
        changeRole: (id: string, role: string) =>
            apiFetch(`/api/team/members/${id}`, { method: 'PATCH', body: JSON.stringify({ role }) }),
        remove: (id: string) => apiFetch(`/api/team/members/${id}`, { method: 'DELETE' }),
    },
    usage: {
        get: () => apiFetch('/api/usage'),
    },
};
