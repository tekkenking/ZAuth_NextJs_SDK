"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("../src/client");
// Mock pkce-challenge
jest.mock('pkce-challenge', () => {
    return jest.fn().mockResolvedValue({
        code_verifier: 'mock-code-verifier-1234567890abcdefghijklmnopqrstuvwxyz',
        code_challenge: 'mock-code-challenge-1234567890abcdefghijklmnopqrstuvwxyz',
    });
});
describe('ZAuthClient', () => {
    const mockConfig = {
        clientId: 'test-client',
        clientSecret: 'test-secret',
        authUrl: 'http://localhost:8080',
        redirectUri: 'http://localhost:3000/callback',
        scopes: ['openid', 'profile', 'email'],
    };
    let client;
    beforeEach(() => {
        client = new client_1.ZAuthClient(mockConfig);
    });
    describe('PKCE Generation', () => {
        it('should generate valid PKCE challenge pair', async () => {
            const { codeVerifier, codeChallenge } = await client.generatePKCE();
            expect(codeVerifier).toBeDefined();
            expect(codeChallenge).toBeDefined();
            expect(typeof codeVerifier).toBe('string');
            expect(typeof codeChallenge).toBe('string');
            // PKCE spec requires verifier to be >= 43 characters
            expect(codeVerifier.length).toBeGreaterThan(40);
            expect(codeChallenge.length).toBeGreaterThan(40);
        });
        it('should generate unique PKCE pairs on each call', async () => {
            const pair1 = await client.generatePKCE();
            const pair2 = await client.generatePKCE();
            expect(pair1.codeVerifier).not.toBe(pair2.codeVerifier);
            expect(pair1.codeChallenge).not.toBe(pair2.codeChallenge);
        });
        it('should generate base64url-safe strings (no +, /, or =)', async () => {
            const { codeVerifier, codeChallenge } = await client.generatePKCE();
            // Base64url should not contain +, /, or =
            expect(codeVerifier).not.toMatch(/[+/=]/);
            expect(codeChallenge).not.toMatch(/[+/=]/);
        });
        it('should meet PKCE length requirements', async () => {
            const { codeVerifier, codeChallenge } = await client.generatePKCE();
            // PKCE spec (RFC 7636) requires code_verifier to be 43-128 characters
            expect(codeVerifier.length).toBeGreaterThanOrEqual(43);
            expect(codeVerifier.length).toBeLessThanOrEqual(128);
        });
    });
    describe('State and Nonce Generation', () => {
        it('should generate valid state', () => {
            const state = client.generateState();
            expect(state).toBeDefined();
            expect(typeof state).toBe('string');
            expect(state.length).toBeGreaterThan(30);
        });
        it('should generate unique states', () => {
            const state1 = client.generateState();
            const state2 = client.generateState();
            expect(state1).not.toBe(state2);
        });
        it('should generate valid nonce', () => {
            const nonce = client.generateNonce();
            expect(nonce).toBeDefined();
            expect(typeof nonce).toBe('string');
            expect(nonce.length).toBeGreaterThan(30);
        });
        it('should generate unique nonces', () => {
            const nonce1 = client.generateNonce();
            const nonce2 = client.generateNonce();
            expect(nonce1).not.toBe(nonce2);
        });
    });
    describe('Authorization URL Building', () => {
        it('should build valid authorization URL with all parameters', () => {
            const params = {
                state: 'test-state',
                nonce: 'test-nonce',
                codeChallenge: 'test-challenge',
            };
            const url = client.buildAuthorizationUrl(params);
            expect(url).toContain('http://localhost:8080/authorize');
            expect(url).toContain('response_type=code');
            expect(url).toContain('client_id=test-client');
            expect(url).toContain('redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fcallback');
            expect(url).toContain('scope=openid%20profile%20email');
            expect(url).toContain('state=test-state');
            expect(url).toContain('nonce=test-nonce');
            expect(url).toContain('code_challenge=test-challenge');
            expect(url).toContain('code_challenge_method=S256');
        });
        it('should use custom scope if provided', () => {
            const params = {
                state: 'test-state',
                nonce: 'test-nonce',
                codeChallenge: 'test-challenge',
                scope: 'openid custom',
            };
            const url = client.buildAuthorizationUrl(params);
            expect(url).toContain('scope=openid%20custom');
        });
        it('should properly encode redirect URI', () => {
            const clientWithSpecialChars = new client_1.ZAuthClient({
                ...mockConfig,
                redirectUri: 'http://localhost:3000/callback?test=value&foo=bar',
            });
            const params = {
                state: 'state',
                nonce: 'nonce',
                codeChallenge: 'challenge',
            };
            const url = clientWithSpecialChars.buildAuthorizationUrl(params);
            expect(url).toContain('redirect_uri=');
            expect(decodeURIComponent(url)).toContain('redirect_uri=http://localhost:3000/callback?test=value&foo=bar');
        });
    });
    describe('Logout URL Building', () => {
        it('should return post-logout redirect URI', () => {
            const logoutUrl = client.buildLogoutUrl();
            expect(logoutUrl).toBe('/');
        });
        it('should use custom post-logout redirect URI if provided', () => {
            const customClient = new client_1.ZAuthClient({
                ...mockConfig,
                postLogoutRedirectUri: '/goodbye',
            });
            const logoutUrl = customClient.buildLogoutUrl();
            expect(logoutUrl).toBe('/goodbye');
        });
    });
    describe('Configuration', () => {
        it('should use default scopes if not provided', () => {
            const clientWithoutScopes = new client_1.ZAuthClient({
                clientId: 'test',
                authUrl: 'http://localhost:8080',
                redirectUri: 'http://localhost:3000/callback',
            });
            const params = {
                state: 'state',
                nonce: 'nonce',
                codeChallenge: 'challenge',
            };
            const url = clientWithoutScopes.buildAuthorizationUrl(params);
            expect(url).toContain('scope=openid%20profile%20email');
        });
        it('should use default post-logout redirect URI if not provided', () => {
            const clientWithoutPostLogout = new client_1.ZAuthClient({
                clientId: 'test',
                authUrl: 'http://localhost:8080',
                redirectUri: 'http://localhost:3000/callback',
            });
            const logoutUrl = clientWithoutPostLogout.buildLogoutUrl();
            expect(logoutUrl).toBe('/');
        });
        it('should handle missing client secret', () => {
            const publicClient = new client_1.ZAuthClient({
                clientId: 'test',
                authUrl: 'http://localhost:8080',
                redirectUri: 'http://localhost:3000/callback',
            });
            expect(publicClient).toBeDefined();
        });
    });
});
