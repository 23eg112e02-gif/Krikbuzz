import { readJson } from './storage.js';

export function readAuth() {
  return readJson('krikbuzz-auth', null);
}

export async function api(path, options = {}) {
  const auth = readAuth();
  const headers = { ...(options.headers || {}) };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (auth?.token) headers.Authorization = `Bearer ${auth.token}`;
  const response = await fetch(path, { ...options, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(body.error || `Request failed (${response.status})`);
    err.status = response.status;
    throw err;
  }
  return body;
}
