"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const nock_1 = __importDefault(require("nock"));
const client_1 = require("../src/client");
// Mock pkce-challenge
jest.mock('pkce-challenge', () => {
    return jest.fn().mockResolvedValue({
        code_verifier: 'mock-code-verifier-1234567890abcdefghijklmnopqrstuvwxyz',
        code_challenge: 'mock-code-challenge-1234567890abcdefghijklmnopqrstuvwxyz',
    });
});
describe('ZAuthClient - Integration Tests', () => {
    const mockConfig = {
        clientId: 'test-client',
        clientSecret: 'test-secret',
        authUrl: 'http://localhost:8080',
        redirectUri: 'http://localhost:3000/callback',
    };
    let client;
    beforeEach(() => {
        client = new client_1.ZAuthClient(mockConfig);
        nock_1.default.cleanAll();
    });
    afterEach(() => {
        nock_1.default.cleanAll();
    });
    describe('Token Exchange', () => {
        it('should successfully exchange authorization code for tokens', async () => {
            const mockTokenResponse = {
                access_token: 'mock-access-token',
                refresh_token: 'mock-refresh-token',
                id_token: 'mock-id-token',
                token_type: 'Bearer',
                expires_in: 3600,
            };
            (0, nock_1.default)('http://localhost:8080')
                .post('/token', (body) => {
                return (body.grant_type === 'authorization_code' &&
                    body.code === 'test-auth-code' &&
                    body.client_id === 'test-client' &&
                    body.client_secret === 'test-secret' &&
                    body.redirect_uri === 'http://localhost:3000/callback' &&
                    body.code_verifier === 'test-verifier');
            })
                .reply(200, mockTokenResponse);
            const tokens = await client.exchangeCodeForTokens('test-auth-code', 'test-verifier');
            expect(tokens.access_token).toBe('mock-access-token');
            expect(tokens.refresh_token).toBe('mock-refresh-token');
            expect(tokens.id_token).toBe('mock-id-token');
            expect(tokens.token_type).toBe('Bearer');
            expect(tokens.expires_in).toBe(3600);
            expect(tokens.expires_at).toBeDefined();
            expect(tokens.expires_at).toBeGreaterThan(Date.now());
        });
        it('should throw error on invalid authorization code', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .post('/token')
                .reply(400, { error: 'invalid_grant', error_description: 'Invalid authorization code' });
            await expect(client.exchangeCodeForTokens('invalid-code', 'test-verifier')).rejects.toThrow('Token exchange failed');
        });
        it('should handle network errors during token exchange', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .post('/token')
                .replyWithError('Network error');
            await expect(client.exchangeCodeForTokens('test-code', 'test-verifier')).rejects.toThrow();
        });
        it('should work without client_secret for public clients', async () => {
            const publicClient = new client_1.ZAuthClient({
                clientId: 'public-client',
                authUrl: 'http://localhost:8080',
                redirectUri: 'http://localhost:3000/callback',
            });
            const mockTokenResponse = {
                access_token: 'mock-access-token',
                refresh_token: 'mock-refresh-token',
                id_token: 'mock-id-token',
                token_type: 'Bearer',
                expires_in: 3600,
            };
            (0, nock_1.default)('http://localhost:8080')
                .post('/token', (body) => {
                return (body.grant_type === 'authorization_code' &&
                    !body.client_secret);
            })
                .reply(200, mockTokenResponse);
            const tokens = await publicClient.exchangeCodeForTokens('test-code', 'test-verifier');
            expect(tokens.access_token).toBe('mock-access-token');
        });
    });
    describe('Token Refresh', () => {
        it('should successfully refresh access token', async () => {
            const mockRefreshResponse = {
                access_token: 'new-access-token',
                refresh_token: 'new-refresh-token',
                id_token: 'new-id-token',
                token_type: 'Bearer',
                expires_in: 3600,
            };
            (0, nock_1.default)('http://localhost:8080')
                .post('/token', (body) => {
                return (body.grant_type === 'refresh_token' &&
                    body.refresh_token === 'old-refresh-token' &&
                    body.client_id === 'test-client' &&
                    body.client_secret === 'test-secret');
            })
                .reply(200, mockRefreshResponse);
            const tokens = await client.refreshAccessToken('old-refresh-token');
            expect(tokens.access_token).toBe('new-access-token');
            expect(tokens.refresh_token).toBe('new-refresh-token');
            expect(tokens.id_token).toBe('new-id-token');
            expect(tokens.expires_at).toBeDefined();
        });
        it('should throw error on invalid refresh token', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .post('/token')
                .reply(400, { error: 'invalid_grant', error_description: 'Invalid refresh token' });
            await expect(client.refreshAccessToken('invalid-refresh-token')).rejects.toThrow('Token refresh failed');
        });
        it('should handle expired refresh token', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .post('/token')
                .reply(401, { error: 'invalid_token', error_description: 'Refresh token expired' });
            await expect(client.refreshAccessToken('expired-refresh-token')).rejects.toThrow();
        });
    });
    describe('User Info Retrieval', () => {
        it('should successfully fetch user info with access token', async () => {
            const mockUserInfo = {
                sub: 'user-123',
                email: 'test@example.com',
                email_verified: true,
                name: 'Test User',
                phone_number: '+14155552671',
                phone_verified: true,
                gender: 'male',
                country_code: 'US',
            };
            (0, nock_1.default)('http://localhost:8080')
                .get('/userinfo')
                .matchHeader('Authorization', 'Bearer test-access-token')
                .reply(200, mockUserInfo);
            const userInfo = await client.getUserInfo('test-access-token');
            expect(userInfo.sub).toBe('user-123');
            expect(userInfo.email).toBe('test@example.com');
            expect(userInfo.email_verified).toBe(true);
            expect(userInfo.name).toBe('Test User');
            expect(userInfo.phone_number).toBe('+14155552671');
            expect(userInfo.gender).toBe('male');
            expect(userInfo.country_code).toBe('US');
        });
        it('should throw error with invalid access token', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .get('/userinfo')
                .reply(401, { error: 'invalid_token' });
            await expect(client.getUserInfo('invalid-token')).rejects.toThrow('Failed to fetch user info');
        });
        it('should handle expired access token', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .get('/userinfo')
                .reply(401, { error: 'token_expired' });
            await expect(client.getUserInfo('expired-token')).rejects.toThrow();
        });
    });
    describe('Token Revocation', () => {
        it('should successfully revoke refresh token', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .post('/revoke', (body) => {
                return (body.token === 'test-refresh-token' &&
                    body.token_type_hint === 'refresh_token' &&
                    body.client_id === 'test-client' &&
                    body.client_secret === 'test-secret');
            })
                .reply(200);
            await expect(client.revokeToken('test-refresh-token', 'refresh_token')).resolves.not.toThrow();
        });
        it('should successfully revoke access token', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .post('/revoke', (body) => {
                return (body.token === 'test-access-token' &&
                    body.token_type_hint === 'access_token');
            })
                .reply(200);
            await expect(client.revokeToken('test-access-token', 'access_token')).resolves.not.toThrow();
        });
        it('should use refresh_token as default token type hint', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .post('/revoke', (body) => {
                return body.token_type_hint === 'refresh_token';
            })
                .reply(200);
            await expect(client.revokeToken('test-token')).resolves.not.toThrow();
        });
        it('should throw error on revocation failure', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .post('/revoke')
                .reply(500, { error: 'server_error' });
            await expect(client.revokeToken('test-token')).rejects.toThrow('Token revocation failed');
        });
        it('should handle network errors during revocation', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .post('/revoke')
                .replyWithError('Network error');
            await expect(client.revokeToken('test-token')).rejects.toThrow();
        });
    });
    describe('Error Handling', () => {
        it('should handle malformed JSON responses', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .post('/token')
                .reply(200, 'not-valid-json');
            await expect(client.exchangeCodeForTokens('test-code', 'test-verifier')).rejects.toThrow();
        });
        it('should handle 500 server errors', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .post('/token')
                .reply(500, { error: 'internal_server_error' });
            await expect(client.exchangeCodeForTokens('test-code', 'test-verifier')).rejects.toThrow();
        });
        it('should handle timeouts', async () => {
            (0, nock_1.default)('http://localhost:8080')
                .post('/token')
                .delayConnection(5000)
                .reply(200, {});
            await expect(client.exchangeCodeForTokens('test-code', 'test-verifier')).rejects.toThrow();
        }, 10000);
    });
    describe('URL Encoding', () => {
        it('should properly encode special characters in redirect URI', () => {
            const clientWithSpecialChars = new client_1.ZAuthClient({
                ...mockConfig,
                redirectUri: 'http://localhost:3000/callback?param=value&foo=bar',
            });
            const url = clientWithSpecialChars.buildAuthorizationUrl({
                state: 'state',
                nonce: 'nonce',
                codeChallenge: 'challenge',
            });
            const urlObj = new URL(url);
            const redirectUri = urlObj.searchParams.get('redirect_uri');
            expect(redirectUri).toBe('http://localhost:3000/callback?param=value&foo=bar');
        });
        it('should handle spaces in scope', () => {
            const url = client.buildAuthorizationUrl({
                state: 'state',
                nonce: 'nonce',
                codeChallenge: 'challenge',
                scope: 'openid profile email custom:scope',
            });
            expect(url).toContain('scope=openid%20profile%20email%20custom%3Ascope');
        });
    });
});
