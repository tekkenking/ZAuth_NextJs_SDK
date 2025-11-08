export interface ZAuthConfig {
  /**
   * OAuth2 client ID from ZAuth admin panel
   */
  clientId: string;

  /**
   * OAuth2 client secret (for confidential clients only)
   * Leave undefined for public clients (browser apps)
   */
  clientSecret?: string;

  /**
   * ZAuth server URL
   * @example "http://localhost:8080" or "https://auth.yourcompany.com"
   */
  authUrl: string;

  /**
   * Redirect URI after successful authentication
   * Must match exactly what's registered in ZAuth
   * @example "http://localhost:3000/auth/callback"
   */
  redirectUri: string;

  /**
   * OAuth2 scopes to request
   * @default ["openid", "profile", "email"]
   */
  scopes?: string[];

  /**
   * Where to redirect after logout
   * @default "/"
   */
  postLogoutRedirectUri?: string;
}

export interface TokenSet {
  access_token: string;
  refresh_token: string;
  id_token: string;
  token_type: 'Bearer';
  expires_in: number;
  expires_at?: number; // Calculated client-side
}

export interface UserInfo {
  sub: string; // User ID
  email: string;
  email_verified: boolean;
  name: string;
  phone_number?: string;
  phone_verified?: boolean;
  gender?: string;
  country_code?: string;
  picture?: string;
  locale?: string;
  timezone?: string;
}

export interface Session {
  user: UserInfo;
  tokens: TokenSet;
  expiresAt: number;
}

export interface PKCEPair {
  codeVerifier: string;
  codeChallenge: string;
}

export interface AuthorizationUrlParams {
  state: string;
  nonce: string;
  codeChallenge: string;
  scope?: string;
}
