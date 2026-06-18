type RequestOptions = RequestInit;

export async function httpClient(url: string, options: RequestOptions = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  return fetch(url, {
    ...options,
    headers,
  });
}

export const http = {
  get: (url: string, options?: RequestOptions) =>
    httpClient(url, { ...options, method: 'GET' }),

  post: (url: string, data?: unknown, options?: RequestOptions) =>
    httpClient(url, {
      ...options,
      method: 'POST',
      body: JSON.stringify(data ?? {}),
    }),

  put: (url: string, data?: unknown, options?: RequestOptions) =>
    httpClient(url, {
      ...options,
      method: 'PUT',
      body: JSON.stringify(data ?? {}),
    }),

  delete: (url: string, options?: RequestOptions) =>
    httpClient(url, { ...options, method: 'DELETE' }),
};
