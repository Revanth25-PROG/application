const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function parseError(response) {
  try {
    const data = await response.json();
    if (typeof data.detail === 'string') return data.detail;
    if (data.error) return data.error;
    return JSON.stringify(data);
  } catch {
    const text = await response.text().catch(() => '');
    return text || `Request failed with status ${response.status}`;
  }
}

export async function apiRequest(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  return res.json();
}

export const api = {
  health: () => apiRequest('/api/health'),
  getDashboardStats: () => apiRequest('/api/dashboard/stats'),

  // Documents
  listDocuments: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.status) qs.set('status', params.status);
    if (params.file_type) qs.set('file_type', params.file_type);
    const query = qs.toString();
    return apiRequest(`/api/documents${query ? `?${query}` : ''}`);
  },
  getDocument: (id) => apiRequest(`/api/documents/${id}`),
  getDocumentChunks: (id) => apiRequest(`/api/documents/${id}/chunks`),
  reindexDocument: (id) => apiRequest(`/api/documents/${id}/reindex`, { method: 'POST' }),
  deleteDocument: (id) => apiRequest(`/api/documents/${id}`, { method: 'DELETE' }),

  uploadDocuments: (files, onProgress) =>
    new Promise((resolve, reject) => {
      const formData = new FormData();
      Array.from(files).forEach((file) => formData.append('files', file));

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE}/api/documents/upload`);

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && typeof onProgress === 'function') {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            reject(new Error('Invalid JSON response from upload endpoint.'));
          }
        } else {
          try {
            const err = JSON.parse(xhr.responseText);
            reject(new Error(err.detail || `Upload failed (${xhr.status})`));
          } catch {
            reject(new Error(`Upload failed (${xhr.status})`));
          }
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading files.'));
      xhr.send(formData);
    }),

  // Conversations & History
  listConversations: () => apiRequest('/api/history'),
  createConversation: (title = 'New Conversation') =>
    apiRequest('/api/history', {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),
  getConversation: (id) => apiRequest(`/api/history/${id}`),
  renameConversation: (id, title) =>
    apiRequest(`/api/history/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    }),
  clearConversation: (id) => apiRequest(`/api/history/${id}/clear`, { method: 'POST' }),
  deleteConversation: (id) => apiRequest(`/api/history/${id}`, { method: 'DELETE' }),

  /**
   * Send a RAG chat message and consume Server-Sent Events (SSE) incrementally.
   */
  streamChat: async (payload, handlers = {}, signal) => {
    const res = await fetch(`${API_BASE}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, stream: true }),
      signal,
    });

    if (!res.ok) {
      throw new Error(await parseError(res));
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split('\n\n');
      buffer = events.pop() || '';

      for (const rawEvent of events) {
        const lines = rawEvent.split('\n');
        let eventName = 'message';
        let dataStr = '';

        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataStr += line.slice(5).trim();
          }
        }

        if (!dataStr) continue;
        let data;
        try {
          data = JSON.parse(dataStr);
        } catch {
          continue;
        }

        if (eventName === 'meta' && handlers.onMeta) handlers.onMeta(data);
        else if (eventName === 'token' && handlers.onToken) handlers.onToken(data.token || '');
        else if (eventName === 'done' && handlers.onDone) handlers.onDone(data);
        else if (eventName === 'error' && handlers.onError) handlers.onError(data.error || 'Unknown error');
      }
    }
  },
};
