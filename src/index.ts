import { ZAuthClient } from './client';
import { SessionManager } from './session';
import type { ZAuthConfig, Session } from './types';

export class ZAuth {
  private client: ZAuthClient;

  constructor(config: ZAuthConfig) {
    this.client = new ZAuthClient(config);
  }

  /**
   * Get current session (server-side only)
   */
  async getSession(): Promise<Session | null> {
    const session = await SessionManager.getSession();
    
    if (!session) {
      return null;
    }

    // Auto-refresh if token is expired
    if (SessionManager.isTokenExpired(session)) {
      try {
        const newTokens = await this.client.refreshAccessToken(session.tokens.refresh_token);
        await SessionManager.updateTokens(newTokens);
        return await SessionManager.getSession();
      } catch (error) {
        // Refresh failed, clear session
        await SessionManager.clearSession();
        return null;
      }
    }

    return session;
  }

  /**
   * Get user from session (server-side only)
   */
  async getUser() {
    const session = await this.getSession();
    return session?.user || null;
  }

  /**
   * Check if user is authenticated (server-side only)
   */
  async isAuthenticated(): Promise<boolean> {
    const session = await this.getSession();
    return session !== null;
  }

  /**
   * Start OAuth2 authorization flow
   * Returns authorization URL to redirect user to
   */
  async getAuthorizationUrl(): Promise<{ url: string; state: string; nonce: string; codeVerifier: string }> {
    const { codeVerifier, codeChallenge } = await this.client.generatePKCE();
    const state = this.client.generateState();
    const nonce = this.client.generateNonce();

    const url = this.client.buildAuthorizationUrl({
      state,
      nonce,
      codeChallenge,
    });

    return { url, state, nonce, codeVerifier };
  }

  /**
   * Complete OAuth2 flow after redirect
   */
  async handleCallback(code: string, codeVerifier: string): Promise<Session> {
    // Exchange code for tokens
    const tokens = await this.client.exchangeCodeForTokens(code, codeVerifier);

    // Fetch user info
    const user = await this.client.getUserInfo(tokens.access_token);

    // Create session
    const session: Session = {
      user,
      tokens,
      expiresAt: tokens.expires_at || Date.now() + (tokens.expires_in * 1000),
    };

    // Store session
    await SessionManager.setSession(session);

    return session;
  }

  /**
   * Logout user
   */
  async logout(): Promise<void> {
    const session = await SessionManager.getSession();
    
    if (session) {
      try {
        // Revoke refresh token
        await this.client.revokeToken(session.tokens.refresh_token, 'refresh_token');
      } catch (error) {
        console.error('Failed to revoke token:', error);
      }
    }

    // Clear session
    await SessionManager.clearSession();
  }

  /**
   * Manually refresh tokens
   */
  async refreshTokens(): Promise<Session | null> {
    const session = await SessionManager.getSession();
    
    if (!session) {
      return null;
    }

    try {
      const newTokens = await this.client.refreshAccessToken(session.tokens.refresh_token);
      await SessionManager.updateTokens(newTokens);
      return await SessionManager.getSession();
    } catch (error) {
      await SessionManager.clearSession();
      throw error;
    }
  }
}

// Export types
export * from './types';
export { ZAuthClient } from './client';
export { SessionManager } from './session';
