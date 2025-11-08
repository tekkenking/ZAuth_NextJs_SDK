"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * @jest-environment node
 */
const session_1 = require("../src/session");
// Mock next/headers
jest.mock('next/headers', () => ({
    cookies: jest.fn(),
}));
describe('SessionManager', () => {
    let mockCookies;
    const mockUserInfo = {
        sub: 'user-123',
        email: 'test@example.com',
        email_verified: true,
        name: 'Test User',
    };
    const mockTokenSet = {
        access_token: 'access-token',
        refresh_token: 'refresh-token',
        id_token: 'id-token',
        token_type: 'Bearer',
        expires_in: 3600,
        expires_at: Date.now() + 3600000, // 1 hour from now
    };
    const mockSession = {
        user: mockUserInfo,
        tokens: mockTokenSet,
        expiresAt: mockTokenSet.expires_at,
    };
    beforeEach(() => {
        jest.clearAllMocks();
        mockCookies = {
            get: jest.fn(),
            set: jest.fn(),
            delete: jest.fn(),
        };
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { cookies } = require('next/headers');
        cookies.mockReturnValue(mockCookies);
    });
    describe('setSession', () => {
        it('should store session in HTTP-only cookie', async () => {
            await session_1.SessionManager.setSession(mockSession);
            expect(mockCookies.set).toHaveBeenCalledWith('zauth_session', expect.any(String), expect.objectContaining({
                httpOnly: true,
                sameSite: 'lax',
                maxAge: 604800, // 7 days
                path: '/',
            }));
        });
        it('should enable secure flag in production', async () => {
            const originalEnv = process.env.NODE_ENV;
            process.env.NODE_ENV = 'production';
            await session_1.SessionManager.setSession(mockSession);
            expect(mockCookies.set).toHaveBeenCalledWith('zauth_session', expect.any(String), expect.objectContaining({
                secure: true,
            }));
            process.env.NODE_ENV = originalEnv;
        });
        it('should not enable secure flag in development', async () => {
            const originalEnv = process.env.NODE_ENV;
            process.env.NODE_ENV = 'development';
            await session_1.SessionManager.setSession(mockSession);
            const setCalls = mockCookies.set.mock.calls;
            const cookieOptions = setCalls[0][2];
            expect(cookieOptions.secure).toBeUndefined();
            process.env.NODE_ENV = originalEnv;
        });
        it('should serialize session as JSON', async () => {
            await session_1.SessionManager.setSession(mockSession);
            const setCalls = mockCookies.set.mock.calls;
            const serializedSession = setCalls[0][1];
            const parsedSession = JSON.parse(serializedSession);
            expect(parsedSession).toEqual(mockSession);
        });
    });
    describe('getSession', () => {
        it('should retrieve and parse session from cookie', async () => {
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: JSON.stringify(mockSession),
            });
            const session = await session_1.SessionManager.getSession();
            expect(session).toEqual(mockSession);
            expect(mockCookies.get).toHaveBeenCalledWith('zauth_session');
        });
        it('should return null if cookie does not exist', async () => {
            mockCookies.get.mockReturnValue(undefined);
            const session = await session_1.SessionManager.getSession();
            expect(session).toBeNull();
        });
        it('should return null if session is expired', async () => {
            const expiredSession = {
                ...mockSession,
                expiresAt: Date.now() - 1000, // Expired 1 second ago
            };
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: JSON.stringify(expiredSession),
            });
            const session = await session_1.SessionManager.getSession();
            expect(session).toBeNull();
        });
        it('should return null if JSON parsing fails', async () => {
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: 'invalid-json',
            });
            const session = await session_1.SessionManager.getSession();
            expect(session).toBeNull();
        });
        it('should validate session structure', async () => {
            const invalidSession = {
                user: mockUserInfo,
                // Missing tokens and expiresAt
            };
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: JSON.stringify(invalidSession),
            });
            const session = await session_1.SessionManager.getSession();
            expect(session).toBeNull();
        });
    });
    describe('updateTokens', () => {
        it('should update tokens in existing session', async () => {
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: JSON.stringify(mockSession),
            });
            const newTokens = {
                access_token: 'new-access-token',
                refresh_token: 'new-refresh-token',
                id_token: 'new-id-token',
                token_type: 'Bearer',
                expires_in: 3600,
                expires_at: Date.now() + 3600000,
            };
            await session_1.SessionManager.updateTokens(newTokens);
            const setCalls = mockCookies.set.mock.calls;
            const updatedSession = JSON.parse(setCalls[0][1]);
            expect(updatedSession.tokens).toEqual(newTokens);
            expect(updatedSession.expiresAt).toBe(newTokens.expires_at);
            expect(updatedSession.user).toEqual(mockUserInfo);
        });
        it('should throw error if no existing session', async () => {
            mockCookies.get.mockReturnValue(undefined);
            const newTokens = {
                access_token: 'new-access-token',
                refresh_token: 'new-refresh-token',
                id_token: 'new-id-token',
                token_type: 'Bearer',
                expires_in: 3600,
                expires_at: Date.now() + 3600000,
            };
            await expect(session_1.SessionManager.updateTokens(newTokens)).rejects.toThrow('No existing session to update');
        });
        it('should recalculate expiresAt from expires_at', async () => {
            mockCookies.get.mockReturnValue({
                name: 'zauth_session',
                value: JSON.stringify(mockSession),
            });
            const futureTimestamp = Date.now() + 7200000; // 2 hours from now
            const newTokens = {
                access_token: 'new-access-token',
                refresh_token: 'new-refresh-token',
                id_token: 'new-id-token',
                token_type: 'Bearer',
                expires_in: 7200,
                expires_at: futureTimestamp,
            };
            await session_1.SessionManager.updateTokens(newTokens);
            const setCalls = mockCookies.set.mock.calls;
            const updatedSession = JSON.parse(setCalls[0][1]);
            expect(updatedSession.expiresAt).toBe(futureTimestamp);
        });
    });
    describe('clearSession', () => {
        it('should delete session cookie', async () => {
            await session_1.SessionManager.clearSession();
            expect(mockCookies.delete).toHaveBeenCalledWith('zauth_session');
        });
        it('should not throw error if cookie does not exist', async () => {
            mockCookies.delete.mockImplementation(() => {
                // No-op
            });
            await expect(session_1.SessionManager.clearSession()).resolves.not.toThrow();
        });
    });
    describe('isTokenExpired', () => {
        it('should return false if token has more than 5 minutes left', () => {
            const session = {
                ...mockSession,
                expiresAt: Date.now() + 600000, // 10 minutes from now
            };
            const isExpired = session_1.SessionManager.isTokenExpired(session);
            expect(isExpired).toBe(false);
        });
        it('should return true if token expires within 5 minutes', () => {
            const session = {
                ...mockSession,
                expiresAt: Date.now() + 240000, // 4 minutes from now
            };
            const isExpired = session_1.SessionManager.isTokenExpired(session);
            expect(isExpired).toBe(true);
        });
        it('should return true if token is already expired', () => {
            const session = {
                ...mockSession,
                expiresAt: Date.now() - 1000, // Expired 1 second ago
            };
            const isExpired = session_1.SessionManager.isTokenExpired(session);
            expect(isExpired).toBe(true);
        });
        it('should use 5-minute buffer for auto-refresh', () => {
            const fiveMinutesFromNow = Date.now() + 300000; // Exactly 5 minutes
            const session = {
                ...mockSession,
                expiresAt: fiveMinutesFromNow,
            };
            const isExpired = session_1.SessionManager.isTokenExpired(session);
            // Should be true because we want to refresh at or before 5 minutes
            expect(isExpired).toBe(true);
        });
        it('should handle edge case of expires_at being undefined', () => {
            const session = {
                ...mockSession,
                tokens: {
                    ...mockTokenSet,
                    expires_at: undefined,
                },
                expiresAt: 0, // Invalid timestamp
            };
            const isExpired = session_1.SessionManager.isTokenExpired(session);
            expect(isExpired).toBe(true);
        });
    });
    describe('Cookie Security', () => {
        it('should set httpOnly to prevent XSS attacks', async () => {
            await session_1.SessionManager.setSession(mockSession);
            const setCalls = mockCookies.set.mock.calls;
            const cookieOptions = setCalls[0][2];
            expect(cookieOptions.httpOnly).toBe(true);
        });
        it('should set sameSite to lax for CSRF protection', async () => {
            await session_1.SessionManager.setSession(mockSession);
            const setCalls = mockCookies.set.mock.calls;
            const cookieOptions = setCalls[0][2];
            expect(cookieOptions.sameSite).toBe('lax');
        });
        it('should set path to root for site-wide access', async () => {
            await session_1.SessionManager.setSession(mockSession);
            const setCalls = mockCookies.set.mock.calls;
            const cookieOptions = setCalls[0][2];
            expect(cookieOptions.path).toBe('/');
        });
        it('should set maxAge to 7 days', async () => {
            await session_1.SessionManager.setSession(mockSession);
            const setCalls = mockCookies.set.mock.calls;
            const cookieOptions = setCalls[0][2];
            expect(cookieOptions.maxAge).toBe(604800); // 7 days in seconds
        });
    });
});
