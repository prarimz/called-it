// Who is calling? Verifies the Privy access token the app sends as
// "Authorization: Bearer <token>". The app secret lives only here (a Worker
// secret / apps/api/.env), never in the app bundle.
import { PrivyClient } from '@privy-io/node';

let client: PrivyClient | null = null;

function privy(): PrivyClient | null {
  const appId = process.env.PRIVY_APP_ID;
  const appSecret = process.env.PRIVY_APP_SECRET;
  if (!appId || !appSecret) return null;
  client ??= new PrivyClient({ appId, appSecret });
  return client;
}

export interface Caller {
  /** Privy user id (a DID like "did:privy:..."). */
  userId: string;
  sessionId: string;
}

/** The signed-in caller, or null when there is no valid token. Never throws. */
export async function getCaller(authorization: string | undefined): Promise<Caller | null> {
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const p = privy();
  if (!token || !p) return null;
  try {
    const claims = await p.utils().auth().verifyAccessToken(token);
    return { userId: claims.user_id, sessionId: claims.session_id };
  } catch {
    return null;
  }
}

export const authConfigured = () => Boolean(process.env.PRIVY_APP_ID && process.env.PRIVY_APP_SECRET);
