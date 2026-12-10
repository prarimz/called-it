import { API_URL } from './api';
import { getAuthToken } from './sync';

export interface CallComment {
  id: string;
  at: string;
  handle: string;
  text: string;
}

/** Newest first. Empty when offline. */
export async function fetchComments(takeId: string): Promise<CallComment[]> {
  try {
    const res = await fetch(`${API_URL}/takes/${encodeURIComponent(takeId)}/comments`);
    if (!res.ok) return [];
    return ((await res.json()) as { comments: CallComment[] }).comments ?? [];
  } catch {
    return [];
  }
}

/** Posts as the signed-in user. Returns the saved comment, or an error to show. */
export async function postComment(takeId: string, text: string, handle: string): Promise<{ comment?: CallComment; error?: string }> {
  const token = await getAuthToken();
  if (!token) return { error: 'Sign in to comment.' };
  try {
    const res = await fetch(`${API_URL}/takes/${encodeURIComponent(takeId)}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text, handle }),
    });
    const data = (await res.json().catch(() => ({}))) as { comment?: CallComment; error?: string };
    return res.ok ? { comment: data.comment } : { error: data.error ?? 'Couldn’t post that. Try again.' };
  } catch {
    return { error: 'Can’t reach Foresia right now.' };
  }
}
