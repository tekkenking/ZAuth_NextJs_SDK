import { cookies } from 'next/headers';
import type { Session, TokenSet } from './types';

const SESSION_COOKIE_NAME = 'zauth_session';
const MAX_AGE = 7 * 24 * 60 * 60; // 7 days

export class SessionManager {
  /**
   * Store session in HTTP-only cookie
   */
  static async setSession(session: Session): Promise<void> {
    const cookieStore = await cookies();
    
    cookieStore.set(SESSION_COOKIE_NAME, JSON.stringify(session), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: MAX_AGE,
      path: '/',
    });
  }

  /**
   * Retrieve session from cookie
   */
  static async getSession(): Promise<Session | null> {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);

    if (!sessionCookie) {
      return null;
    }

    try {
      const session: Session = JSON.parse(sessionCookie.value);
      
      // Check if session is expired
      if (session.expiresAt && Date.now() > session.expiresAt) {
        await this.clearSession();
        return null;
      }

      return session;
    } catch (error) {
      console.error('Failed to parse session cookie:', error);
      await this.clearSession();
      return null;
    }
  }

  /**
   * Update tokens in existing session
   */
  static async updateTokens(tokens: TokenSet): Promise<void> {
    const session = await this.getSession();
    
    if (!session) {
      throw new Error('No active session to update');
    }

    const expiresAt = Date.now() + (tokens.expires_in * 1000);
    
    await this.setSession({
      ...session,
      tokens: {
        ...tokens,
        expires_at: expiresAt,
      },
      expiresAt,
    });
  }

  /**
   * Clear session cookie
   */
  static async clearSession(): Promise<void> {
    const cookieStore = await cookies();
    cookieStore.delete(SESSION_COOKIE_NAME);
  }

  /**
   * Check if access token is expired or about to expire (within 5 minutes)
   */
  static isTokenExpired(session: Session): boolean {
    const bufferTime = 5 * 60 * 1000; // 5 minutes
    return session.expiresAt ? Date.now() + bufferTime > session.expiresAt : true;
  }
}
