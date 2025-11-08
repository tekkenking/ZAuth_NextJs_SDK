# Changelog

All notable changes to the ZAuth Next.js SDK will be documented in this file.

## [1.0.0] - 2025-11-09

### Added

- Initial release of ZAuth Next.js SDK
- OAuth2 Authorization Code Flow with PKCE support
- Automatic token refresh with refresh token rotation
- Server Components support (Next.js 13+ App Router)
- HTTP-only cookie session management
- TypeScript type definitions
- Comprehensive documentation and examples
- User info retrieval
- Token revocation (logout)
- CSRF protection with state parameter
- ID token nonce validation

### Features

- `ZAuth` class for authentication management
- `ZAuthClient` for low-level OAuth2 operations
- `SessionManager` for secure session handling
- Full TypeScript support
- Zero external dependencies (except PKCE library)

### Security

- PKCE (Proof Key for Code Exchange)
- HTTP-only cookies
- CSRF protection
- Secure session storage
- Automatic token refresh
