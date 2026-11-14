export async function readJsonResponse<T>(response: Response): Promise<T | null> {
  const contentType = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json' && !contentType?.endsWith('+json')) return null;
  const body = await response.text();
  if (!body.trim()) return null;
  try {
    return JSON.parse(body) as T;
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

export function apiResponseError(
  data: { error?: unknown } | null,
  response: Response,
  fallback: string,
) {
  if (data && typeof data.error === 'string') return data.error;
  const contentType = response.headers.get('content-type')?.slice(0, 100) || 'no content type';
  return `${fallback} The server returned HTTP ${response.status} with ${contentType} from ${response.url}. Check that this page and its API use the same local server.`;
}
