import pkceChallenge from 'pkce-challenge';
import type { ZAuthConfig, PKCEPair, AuthorizationUrlParams, TokenSet, UserInfo } from './types';

export class ZAuthClient {
  private config: Required<ZAuthConfig>;

  constructor(config: ZAuthConfig) {
    this.config = {
      ...config,
      scopes: config.scopes || ['openid', 'profile', 'email'],
      postLogoutRedirectUri: config.postLogoutRedirectUri || '/',
      clientSecret: config.clientSecret || '',
    };
  }

  /**
   * Generate PKCE challenge for secure authorization
   */
  async generatePKCE(): Promise<PKCEPair> {
    const { code_verifier, code_challenge } = await pkceChallenge();
    return {
      codeVerifier: code_verifier,
      codeChallenge: code_challenge,
    };
  }

  /**
   * Generate random state for CSRF protection
   */
  generateState(): string {
    return this.generateRandomString(32);
  }

  /**
   * Generate nonce for ID token validation
   */
  generateNonce(): string {
    return this.generateRandomString(32);
  }

  /**
   * Build authorization URL for OAuth2 flow
   */
  buildAuthorizationUrl(params: AuthorizationUrlParams): string {
    const url = new URL(`${this.config.authUrl}/authorize`);
    
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', this.config.clientId);
    url.searchParams.set('redirect_uri', this.config.redirectUri);
    url.searchParams.set('scope', params.scope || this.config.scopes.join(' '));
    url.searchParams.set('state', params.state);
    url.searchParams.set('nonce', params.nonce);
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');

    return url.toString();
  }

  /**
   * Exchange authorization code for tokens
   */
  async exchangeCodeForTokens(code: string, codeVerifier: string): Promise<TokenSet> {
    const response = await fetch(`${this.config.authUrl}/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: this.config.redirectUri,
        client_id: this.config.clientId,
        code_verifier: codeVerifier,
        ...(this.config.clientSecret && { client_secret: this.config.clientSecret }),
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Token exchange failed: ${error}`);
    }

    const tokens: TokenSet = await response.json();
    return {
      ...tokens,
      expires_at: Date.now() + (tokens.expires_in * 1000),
    };
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshAccessToken(refreshToken: string): Promise<TokenSet> {
    const response = await fetch(`${this.config.authUrl}/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: this.config.clientId,
        ...(this.config.clientSecret && { client_secret: this.config.clientSecret }),
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Token refresh failed: ${error}`);
    }

    const tokens: TokenSet = await response.json();
    return {
      ...tokens,
      expires_at: Date.now() + (tokens.expires_in * 1000),
    };
  }

  /**
   * Fetch user info using access token
   */
  async getUserInfo(accessToken: string): Promise<UserInfo> {
    const response = await fetch(`${this.config.authUrl}/userinfo`, {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to fetch user info: ${error}`);
    }

    return response.json();
  }

  /**
   * Revoke token (logout)
   */
  async revokeToken(token: string, tokenTypeHint: 'access_token' | 'refresh_token' = 'refresh_token'): Promise<void> {
    const response = await fetch(`${this.config.authUrl}/revoke`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        token,
        token_type_hint: tokenTypeHint,
        client_id: this.config.clientId,
        ...(this.config.clientSecret && { client_secret: this.config.clientSecret }),
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Token revocation failed: ${error}`);
    }
  }

  /**
   * Build logout URL
   */
  buildLogoutUrl(): string {
    return this.config.postLogoutRedirectUri;
  }

  /**
   * Generate random string for state/nonce
   */
  private generateRandomString(length: number): string {
    const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
    const randomValues = new Uint8Array(length);
    
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(randomValues);
    } else {
      // Fallback for Node.js
      const nodeCrypto = require('crypto');
      nodeCrypto.randomFillSync(randomValues);
    }
    
    return Array.from(randomValues)
      .map(x => charset[x % charset.length])
      .join('');
  }
}
