const BASE = window.location.origin + '/api';

async function request(path, options = {}) {
    const resp = await fetch(BASE + path, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
    });
    if (!resp.ok) throw new Error(`API error: ${resp.status}`);
    return resp.json();
}

export async function getTasks() {
    return request('/tasks');
}

export async function getCurrentTask() {
    return request('/tasks/current');
}

export async function startTask(taskId) {
    return request(`/tasks/${taskId}/start`, { method: 'POST' });
}

export async function confirmTask(taskId, { check_digit, qty_picked } = {}) {
    return request(`/tasks/${taskId}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ check_digit, qty_picked }),
    });
}

export async function reportException(taskId, { type, detail, qty_available } = {}) {
    return request(`/tasks/${taskId}/exception`, {
        method: 'POST',
        body: JSON.stringify({ type, detail, qty_available }),
    });
}

export async function skipTask(taskId) {
    return request(`/tasks/${taskId}/skip`, { method: 'POST' });
}

export async function getSummary() {
    return request('/summary');
}

export async function resetSession() {
    return request('/reset', { method: 'POST' });
}
