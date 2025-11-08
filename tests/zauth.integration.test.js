"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const nock_1 = __importDefault(require("nock"));
const src_1 = require("../src");
// Mock pkce-challenge
jest.mock('pkce-challenge', () => {
    return jest.fn().mockResolvedValue({
        code_verifier: 'mock-code-verifier-1234567890abcdefghijklmnopqrstuvwxyz',
        code_challenge: 'mock-code-challenge-1234567890abcdefghijklmnopqrstuvwxyz',
    });
});
// Mock next/headers
jest.mock('next/headers', () => ({
    cookies: jest.fn(() => ({
        get: jest.fn(),
        set: jest.fn(),
        delete: jest.fn(),
    })),
}));
describe('ZAuth - End-to-End Integration Tests', () => {
    const mockConfig = {
        clientId: 'test-client',
        clientSecret: 'test-secret',
        authUrl: 'http://localhost:8080',
        redirectUri: 'http://localhost:3000/callback',
    };
    let zauth;
    let mockCookies;
    beforeEach(() => {
        jest.clearAllMocks();
        nock_1.default.cleanAll();
        mockCookies = {
            get: jest.fn(),
            set: jest.fn(),
            delete: jest.fn(),
        };
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { cookies } = require('next/headers');
        cookies.mockReturnValue(mockCookies);
        zauth = new src_1.ZAuth(mockConfig);
    });
    afterEach(() => {
        nock_1.default.cleanAll();
    });
    describe('Complete OAuth2 Flow', () => {
        it('should complete full authorization flow from start to session', async () => {
            // Step 1: Generate authorization URL
            const { url, state, nonce, codeVerifier } = await zauth.getAuthorizationUrl();
            expect(url).toContain('http://localhost:8080/authorize');
            expect(url).toContain('response_type=code');
            expect(url).toContain('client_id=test-client');
            expect(url).toContain(`state=${state}`);
            expect(url).toContain(`nonce=${nonce}`);
            expect(codeVerifier).toBeDefined();
            expect(codeVerifier.length).toBeGreaterThan(40);
            // Step 2: Simulate OAuth2 callback with authorization code
            const authCode = 'mock-auth-code';
            // Mock token exchange
            (0, nock_1.default)('http://localhost:8080')
                .post('/token', (body) => {
                return (body.grant_type === 'authorization_code' &&
                    body.code === authCode &&
                    body.code_verifier === codeVerifier);
            })
                .reply(200, {
                access_token: 'mock-access-token',
                refresh_token: 'mock-refresh-token',
                id_token: 'mock-id-token',
                token_type: 'Bearer',
                expires_in: 3600,
            });
            // Mock user info retrieval
            (0, nock_1.default)('http://localhost:8080')
                .get('/userinfo')
                .matchHeader('Authorization', 'Bearer mock-access-token')
                .reply(200, {
                sub: 'user-123',
                email: 'test@example.com',
                email_verified: true,
                name: 'Test User',
            });
            // Step 3: Handle callback
            await zauth.handleCallback(authCode, codeVerifier);
            // Verify session was created
            expect(mockCookies.set).toHaveBeenCalled();
            const setCalls = mockCookies.set.mock.calls;
            const sessionData = JSON.parse(setCalls[0][1]);
            expect(sessionData.user.sub).toBe('user-123');
            expect(sessionData.user.email).toBe('test@example.com');
            expect(sessionData.tokens.access_token).toBe('mock-access-token');
            expect(sessionData.tokens.refresh_token).toBe('mock-refresh-token');
        });
    });
    describe('Session Management', () => {
        it('should retrieve existing valid session', async () => {
            const mockSession = {
                user: {
                    sub: 'user-123',
                    email: 'test@example.com',
                    email_verified: true,
                    name: 'Test User',
                },
                tokens: {
                    access_token: 'mock-access-token',
                    refresh_token: 'mock-refresh-token',
                    id_token: 'mock-id-token',
                    token_type: 'Bearer',
                    expires_in: 3600,
                    expires_at: Date.now() + 3600000, // 1 hour from now
                },
                expiresAt: Date.now() + 3600000,
            };
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: JSON.stringify(mockSession),
            });
            const session = await zauth.getSession();
            expect(session).not.toBeNull();
            expect(session?.user.sub).toBe('user-123');
            expect(session?.tokens.access_token).toBe('mock-access-token');
        });
        it('should auto-refresh expired session', async () => {
            const expiredSession = {
                user: {
                    sub: 'user-123',
                    email: 'test@example.com',
                    email_verified: true,
                    name: 'Test User',
                },
                tokens: {
                    access_token: 'old-access-token',
                    refresh_token: 'old-refresh-token',
                    id_token: 'old-id-token',
                    token_type: 'Bearer',
                    expires_in: 3600,
                    expires_at: Date.now() + 240000, // 4 minutes (within refresh buffer)
                },
                expiresAt: Date.now() + 240000,
            };
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: JSON.stringify(expiredSession),
            });
            // Mock token refresh
            (0, nock_1.default)('http://localhost:8080')
                .post('/token', (body) => {
                return (body.grant_type === 'refresh_token' &&
                    body.refresh_token === 'old-refresh-token');
            })
                .reply(200, {
                access_token: 'new-access-token',
                refresh_token: 'new-refresh-token',
                id_token: 'new-id-token',
                token_type: 'Bearer',
                expires_in: 3600,
            });
            const session = await zauth.getSession();
            expect(session).not.toBeNull();
            expect(mockCookies.set).toHaveBeenCalled();
            // Verify tokens were updated
            const setCalls = mockCookies.set.mock.calls;
            const updatedSession = JSON.parse(setCalls[0][1]);
            expect(updatedSession.tokens.access_token).toBe('new-access-token');
            expect(updatedSession.tokens.refresh_token).toBe('new-refresh-token');
        });
        it('should return null for expired session with invalid refresh token', async () => {
            const expiredSession = {
                user: {
                    sub: 'user-123',
                    email: 'test@example.com',
                    email_verified: true,
                    name: 'Test User',
                },
                tokens: {
                    access_token: 'old-access-token',
                    refresh_token: 'invalid-refresh-token',
                    id_token: 'old-id-token',
                    token_type: 'Bearer',
                    expires_in: 3600,
                    expires_at: Date.now() + 240000,
                },
                expiresAt: Date.now() + 240000,
            };
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: JSON.stringify(expiredSession),
            });
            // Mock failed token refresh
            (0, nock_1.default)('http://localhost:8080')
                .post('/token')
                .reply(400, { error: 'invalid_grant' });
            const session = await zauth.getSession();
            expect(session).toBeNull();
            expect(mockCookies.delete).toHaveBeenCalledWith('zauth_session');
        });
    });
    describe('User Information', () => {
        it('should extract user from session', async () => {
            const mockSession = {
                user: {
                    sub: 'user-123',
                    email: 'test@example.com',
                    email_verified: true,
                    name: 'Test User',
                    phone_number: '+14155552671',
                },
                tokens: {
                    access_token: 'mock-access-token',
                    refresh_token: 'mock-refresh-token',
                    id_token: 'mock-id-token',
                    token_type: 'Bearer',
                    expires_in: 3600,
                    expires_at: Date.now() + 3600000,
                },
                expiresAt: Date.now() + 3600000,
            };
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: JSON.stringify(mockSession),
            });
            const user = await zauth.getUser();
            expect(user).not.toBeNull();
            expect(user?.sub).toBe('user-123');
            expect(user?.email).toBe('test@example.com');
            expect(user?.name).toBe('Test User');
            expect(user?.phone_number).toBe('+14155552671');
        });
        it('should return null when no session exists', async () => {
            mockCookies.get.mockReturnValue(undefined);
            const user = await zauth.getUser();
            expect(user).toBeNull();
        });
    });
    describe('Authentication Status', () => {
        it('should return true when user is authenticated', async () => {
            const mockSession = {
                user: {
                    sub: 'user-123',
                    email: 'test@example.com',
                    email_verified: true,
                },
                tokens: {
                    access_token: 'mock-access-token',
                    refresh_token: 'mock-refresh-token',
                    id_token: 'mock-id-token',
                    token_type: 'Bearer',
                    expires_in: 3600,
                    expires_at: Date.now() + 3600000,
                },
                expiresAt: Date.now() + 3600000,
            };
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: JSON.stringify(mockSession),
            });
            const isAuth = await zauth.isAuthenticated();
            expect(isAuth).toBe(true);
        });
        it('should return false when user is not authenticated', async () => {
            mockCookies.get.mockReturnValue(undefined);
            const isAuth = await zauth.isAuthenticated();
            expect(isAuth).toBe(false);
        });
    });
    describe('Logout Flow', () => {
        it('should revoke tokens and clear session on logout', async () => {
            const mockSession = {
                user: {
                    sub: 'user-123',
                    email: 'test@example.com',
                    email_verified: true,
                },
                tokens: {
                    access_token: 'mock-access-token',
                    refresh_token: 'mock-refresh-token',
                    id_token: 'mock-id-token',
                    token_type: 'Bearer',
                    expires_in: 3600,
                    expires_at: Date.now() + 3600000,
                },
                expiresAt: Date.now() + 3600000,
            };
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: JSON.stringify(mockSession),
            });
            // Mock token revocation
            (0, nock_1.default)('http://localhost:8080')
                .post('/revoke', (body) => {
                return (body.token === 'mock-refresh-token' &&
                    body.token_type_hint === 'refresh_token');
            })
                .reply(200);
            await zauth.logout();
            // Verify token was revoked
            expect(nock_1.default.isDone()).toBe(true);
            // Verify session was cleared
            expect(mockCookies.delete).toHaveBeenCalledWith('zauth_session');
        });
        it('should clear session even if token revocation fails', async () => {
            const mockSession = {
                user: {
                    sub: 'user-123',
                    email: 'test@example.com',
                    email_verified: true,
                },
                tokens: {
                    access_token: 'mock-access-token',
                    refresh_token: 'mock-refresh-token',
                    id_token: 'mock-id-token',
                    token_type: 'Bearer',
                    expires_in: 3600,
                    expires_at: Date.now() + 3600000,
                },
                expiresAt: Date.now() + 3600000,
            };
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: JSON.stringify(mockSession),
            });
            // Mock failed token revocation
            (0, nock_1.default)('http://localhost:8080')
                .post('/revoke')
                .reply(500, { error: 'server_error' });
            await zauth.logout();
            // Session should still be cleared even if revocation failed
            expect(mockCookies.delete).toHaveBeenCalledWith('zauth_session');
        });
        it('should not throw error when logging out with no session', async () => {
            mockCookies.get.mockReturnValue(undefined);
            await expect(zauth.logout()).resolves.not.toThrow();
        });
    });
    describe('Manual Token Refresh', () => {
        it('should manually refresh tokens', async () => {
            const mockSession = {
                user: {
                    sub: 'user-123',
                    email: 'test@example.com',
                    email_verified: true,
                },
                tokens: {
                    access_token: 'old-access-token',
                    refresh_token: 'old-refresh-token',
                    id_token: 'old-id-token',
                    token_type: 'Bearer',
                    expires_in: 3600,
                    expires_at: Date.now() + 3600000,
                },
                expiresAt: Date.now() + 3600000,
            };
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: JSON.stringify(mockSession),
            });
            // Mock token refresh
            (0, nock_1.default)('http://localhost:8080')
                .post('/token', (body) => {
                return (body.grant_type === 'refresh_token' &&
                    body.refresh_token === 'old-refresh-token');
            })
                .reply(200, {
                access_token: 'new-access-token',
                refresh_token: 'new-refresh-token',
                id_token: 'new-id-token',
                token_type: 'Bearer',
                expires_in: 3600,
            });
            await zauth.refreshTokens();
            // Verify tokens were updated
            expect(mockCookies.set).toHaveBeenCalled();
            const setCalls = mockCookies.set.mock.calls;
            const updatedSession = JSON.parse(setCalls[0][1]);
            expect(updatedSession.tokens.access_token).toBe('new-access-token');
        });
        it('should throw error when refreshing with no session', async () => {
            mockCookies.get.mockReturnValue(undefined);
            await expect(zauth.refreshTokens()).rejects.toThrow('No session found');
        });
    });
    describe('Error Scenarios', () => {
        it('should handle token exchange failure gracefully', async () => {
            const { codeVerifier } = await zauth.getAuthorizationUrl();
            // Mock failed token exchange
            (0, nock_1.default)('http://localhost:8080')
                .post('/token')
                .reply(400, { error: 'invalid_grant', error_description: 'Invalid authorization code' });
            await expect(zauth.handleCallback('invalid-code', codeVerifier)).rejects.toThrow('Token exchange failed');
            // Verify no session was created
            expect(mockCookies.set).not.toHaveBeenCalled();
        });
        it('should handle user info fetch failure', async () => {
            const { codeVerifier } = await zauth.getAuthorizationUrl();
            // Mock successful token exchange
            (0, nock_1.default)('http://localhost:8080')
                .post('/token')
                .reply(200, {
                access_token: 'mock-access-token',
                refresh_token: 'mock-refresh-token',
                id_token: 'mock-id-token',
                token_type: 'Bearer',
                expires_in: 3600,
            });
            // Mock failed user info fetch
            (0, nock_1.default)('http://localhost:8080')
                .get('/userinfo')
                .reply(401, { error: 'invalid_token' });
            await expect(zauth.handleCallback('auth-code', codeVerifier)).rejects.toThrow('Failed to fetch user info');
            // Verify no session was created
            expect(mockCookies.set).not.toHaveBeenCalled();
        });
    });
});
