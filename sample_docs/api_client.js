/**
 * Lightweight API client with exponential backoff retry and abort support.
 */
export class DevDocsClient {
  constructor(baseUrl = 'http://localhost:8000', maxRetries = 3) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.maxRetries = maxRetries;
  }

  /**
   * Perform a JSON fetch request with automatic retry on 5xx errors.
   */
  async request(path, options = {}) {
    let lastError = null;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const res = await fetch(`${this.baseUrl}${path}`, {
          ...options,
          headers: {
            'Content-Type': 'application/json',
            ...(options.headers || {}),
          },
        });
        if (!res.ok) {
          if (res.status >= 500 && attempt < this.maxRetries) {
            await this.delay(250 * 2 ** attempt);
            continue;
          }
          const detail = await res.text();
          throw new Error(`HTTP ${res.status}: ${detail}`);
        }
        return await res.json();
      } catch (err) {
        lastError = err;
        if (attempt < this.maxRetries) {
          await this.delay(250 * 2 ** attempt);
        }
      }
    }
    throw lastError;
  }

  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
