# ZAuth Next.js SDK

Official Next.js SDK for ZAuth OAuth2/OIDC authentication. Works seamlessly with Next.js 13+ App Router.

## Features

✅ **OAuth2 + OIDC** - Full Authorization Code Flow with PKCE  
✅ **Automatic Token Refresh** - Seamless token rotation  
✅ **Server Components** - Native Next.js App Router support  
✅ **Type-Safe** - Full TypeScript support  
✅ **Secure** - HTTP-only cookies, PKCE, CSRF protection  
✅ **Zero Config** - Works out of the box

---

## Installation

```bash
npm install @zauth/nextjs
# or
yarn add @zauth/nextjs
# or
pnpm add @zauth/nextjs
```

---

## Quick Start (2 minutes)

### 1. Configure Environment Variables

Create `.env.local`:

```env
ZAUTH_CLIENT_ID=your-client-id
ZAUTH_CLIENT_SECRET=your-client-secret
ZAUTH_AUTH_URL=http://localhost:8080
ZAUTH_REDIRECT_URI=http://localhost:3000/auth/callback
```

### 2. Create ZAuth Instance

Create `lib/zauth.ts`:

```typescript
import { ZAuth } from "@zauth/nextjs";

export const zauth = new ZAuth({
  clientId: process.env.ZAUTH_CLIENT_ID!,
  clientSecret: process.env.ZAUTH_CLIENT_SECRET,
  authUrl: process.env.ZAUTH_AUTH_URL!,
  redirectUri: process.env.ZAUTH_REDIRECT_URI!,
});
```

### 3. Create Login Route

Create `app/auth/login/route.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { zauth } from "@/lib/zauth";

export async function GET(request: NextRequest) {
  const { url, state, nonce, codeVerifier } = zauth.getAuthorizationUrl();

  // Store PKCE data in cookies for callback
  const cookieStore = cookies();
  cookieStore.set("zauth_state", state, { httpOnly: true, maxAge: 600 });
  cookieStore.set("zauth_nonce", nonce, { httpOnly: true, maxAge: 600 });
  cookieStore.set("zauth_verifier", codeVerifier, {
    httpOnly: true,
    maxAge: 600,
  });

  return NextResponse.redirect(url);
}
```

### 4. Create Callback Route

Create `app/auth/callback/route.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { zauth } from "@/lib/zauth";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  const cookieStore = cookies();
  const storedState = cookieStore.get("zauth_state")?.value;
  const codeVerifier = cookieStore.get("zauth_verifier")?.value;

  // Validate state (CSRF protection)
  if (!code || !state || state !== storedState || !codeVerifier) {
    return NextResponse.redirect(new URL("/auth/error", request.url));
  }

  try {
    // Exchange code for tokens and create session
    await zauth.handleCallback(code, codeVerifier);

    // Clean up temporary cookies
    cookieStore.delete("zauth_state");
    cookieStore.delete("zauth_nonce");
    cookieStore.delete("zauth_verifier");

    // Redirect to dashboard or home
    return NextResponse.redirect(new URL("/dashboard", request.url));
  } catch (error) {
    console.error("Authentication failed:", error);
    return NextResponse.redirect(new URL("/auth/error", request.url));
  }
}
```

### 5. Create Logout Route

Create `app/auth/logout/route.ts`:

```typescript
import { NextResponse } from "next/server";
import { zauth } from "@/lib/zauth";

export async function GET() {
  await zauth.logout();
  return NextResponse.redirect(
    new URL("/", process.env.NEXT_PUBLIC_URL || "http://localhost:3000")
  );
}
```

### 6. Use in Server Components

```typescript
import { zauth } from "@/lib/zauth";
import { redirect } from "next/navigation";

export default async function DashboardPage() {
  const user = await zauth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  return (
    <div>
      <h1>Welcome, {user.name}!</h1>
      <p>Email: {user.email}</p>
      {user.phone_number && <p>Phone: {user.phone_number}</p>}

      <a href="/auth/logout">Logout</a>
    </div>
  );
}
```

### 7. Protect Routes with Middleware (Optional)

Create `middleware.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server";
import { zauth } from "@/lib/zauth";

export async function middleware(request: NextRequest) {
  const isAuthenticated = await zauth.isAuthenticated();

  if (!isAuthenticated && request.nextUrl.pathname.startsWith("/dashboard")) {
    return NextResponse.redirect(new URL("/auth/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
```

---

## Complete Example: Notiphy Integration

### Project Structure

```
notiphy/
├── app/
│   ├── auth/
│   │   ├── login/route.ts
│   │   ├── callback/route.ts
│   │   └── logout/route.ts
│   ├── dashboard/
│   │   └── page.tsx
│   └── layout.tsx
├── lib/
│   └── zauth.ts
├── .env.local
└── middleware.ts
```

### Notiphy Dashboard with Authentication

```typescript
// app/dashboard/page.tsx
import { zauth } from "@/lib/zauth";
import { redirect } from "next/navigation";
import { NotificationStats } from "@/components/NotificationStats";

export default async function NotiphyDashboard() {
  const user = await zauth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <h1 className="text-xl font-bold">Notiphy Dashboard</h1>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">{user.email}</span>
              <a
                href="/auth/logout"
                className="text-sm text-red-600 hover:text-red-800"
              >
                Logout
              </a>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <NotificationStats userId={user.sub} />
      </main>
    </div>
  );
}
```

### Making Authenticated API Requests

```typescript
// lib/notiphy-client.ts
import { zauth } from "./zauth";

export class NotiphyClient {
  private baseUrl = process.env.NOTIPHY_API_URL || "http://localhost:4000";

  async sendNotification(data: {
    to: string;
    template: string;
    variables?: Record<string, any>;
  }) {
    const session = await zauth.getSession();

    if (!session) {
      throw new Error("Not authenticated");
    }

    const response = await fetch(`${this.baseUrl}/api/notifications/send`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.tokens.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      throw new Error("Failed to send notification");
    }

    return response.json();
  }

  async getStats() {
    const session = await zauth.getSession();

    if (!session) {
      throw new Error("Not authenticated");
    }

    const response = await fetch(`${this.baseUrl}/api/stats`, {
      headers: {
        Authorization: `Bearer ${session.tokens.access_token}`,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch stats");
    }

    return response.json();
  }
}

export const notiphyClient = new NotiphyClient();
```

### Using in Server Actions

```typescript
// app/actions.ts
"use server";

import { zauth } from "@/lib/zauth";
import { notiphyClient } from "@/lib/notiphy-client";
import { revalidatePath } from "next/cache";

export async function sendWelcomeEmail(email: string) {
  const user = await zauth.getUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  await notiphyClient.sendNotification({
    to: email,
    template: "welcome",
    variables: {
      name: user.name,
    },
  });

  revalidatePath("/dashboard");
}
```

---

## API Reference

### `ZAuth` Class

#### Constructor

```typescript
new ZAuth(config: ZAuthConfig)
```

**Config Options:**

```typescript
interface ZAuthConfig {
  clientId: string; // OAuth2 client ID
  clientSecret?: string; // Client secret (for confidential clients)
  authUrl: string; // ZAuth server URL
  redirectUri: string; // Callback URL
  scopes?: string[]; // Default: ['openid', 'profile', 'email']
  postLogoutRedirectUri?: string; // Post-logout redirect
}
```

#### Methods

##### `getAuthorizationUrl()`

Generates OAuth2 authorization URL with PKCE.

```typescript
const { url, state, nonce, codeVerifier } = zauth.getAuthorizationUrl();
```

Returns:

- `url`: Authorization URL to redirect user to
- `state`: CSRF token (store in cookie)
- `nonce`: ID token validation (store in cookie)
- `codeVerifier`: PKCE verifier (store in cookie)

##### `handleCallback(code, codeVerifier)`

Exchanges authorization code for tokens and creates session.

```typescript
const session = await zauth.handleCallback(code, codeVerifier);
```

##### `getSession()`

Retrieves current session (auto-refreshes if expired).

```typescript
const session = await zauth.getSession();
// Returns Session | null
```

##### `getUser()`

Gets current user from session.

```typescript
const user = await zauth.getUser();
// Returns UserInfo | null
```

##### `isAuthenticated()`

Checks if user is authenticated.

```typescript
const authenticated = await zauth.isAuthenticated();
// Returns boolean
```

##### `logout()`

Revokes tokens and clears session.

```typescript
await zauth.logout();
```

##### `refreshTokens()`

Manually refresh access token.

```typescript
const session = await zauth.refreshTokens();
```

---

### Types

#### `Session`

```typescript
interface Session {
  user: UserInfo;
  tokens: TokenSet;
  expiresAt: number;
}
```

#### `UserInfo`

```typescript
interface UserInfo {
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
```

#### `TokenSet`

```typescript
interface TokenSet {
  access_token: string;
  refresh_token: string;
  id_token: string;
  token_type: "Bearer";
  expires_in: number;
  expires_at?: number;
}
```

---

## Advanced Usage

### Custom Scopes

```typescript
const zauth = new ZAuth({
  clientId: process.env.ZAUTH_CLIENT_ID!,
  authUrl: process.env.ZAUTH_AUTH_URL!,
  redirectUri: process.env.ZAUTH_REDIRECT_URI!,
  scopes: ["openid", "profile", "email", "notifications.send"],
});
```

### Error Handling

```typescript
// app/auth/callback/route.ts
try {
  await zauth.handleCallback(code, codeVerifier);
} catch (error) {
  if (error.message.includes("Invalid authorization code")) {
    // Handle expired code
  } else if (error.message.includes("Token exchange failed")) {
    // Handle token exchange error
  }

  return NextResponse.redirect(new URL("/auth/error", request.url));
}
```

### Accessing Tokens Directly

```typescript
const session = await zauth.getSession();
if (session) {
  const accessToken = session.tokens.access_token;
  const refreshToken = session.tokens.refresh_token;
  const idToken = session.tokens.id_token;
}
```

### Server-Side API Route Protection

```typescript
// app/api/protected/route.ts
import { NextRequest, NextResponse } from "next/server";
import { zauth } from "@/lib/zauth";

export async function GET(request: NextRequest) {
  const user = await zauth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Protected logic here
  return NextResponse.json({ data: "Secret data", user });
}
```

---

## Troubleshooting

### "Invalid redirect_uri" Error

Ensure the `redirect_uri` in your config **exactly matches** what's registered in ZAuth admin panel.

```typescript
// ✅ Correct
redirectUri: "http://localhost:3000/auth/callback";

// ❌ Wrong (missing trailing slash, wrong port, etc.)
redirectUri: "http://localhost:3000/auth/callback/";
redirectUri: "http://localhost:3001/auth/callback";
```

### "No session found" in Server Components

Make sure you're calling ZAuth methods in **Server Components** or **Server Actions**, not Client Components.

```typescript
// ✅ Server Component
export default async function Page() {
  const user = await zauth.getUser();
}

// ❌ Client Component
("use client");
export default function Page() {
  const user = await zauth.getUser(); // Won't work!
}
```

### Token Refresh Issues

Tokens auto-refresh when accessing `getSession()`. If refresh fails, the session is cleared and user needs to re-authenticate.

```typescript
const session = await zauth.getSession();
if (!session) {
  redirect("/auth/login");
}
```

---

## Security Best Practices

✅ **Use HTTPS in production** - Set `NODE_ENV=production`  
✅ **Store client_secret securely** - Never commit to version control  
✅ **Validate state parameter** - Prevents CSRF attacks  
✅ **Use HTTP-only cookies** - Prevents XSS attacks  
✅ **Implement PKCE** - Already built-in  
✅ **Rotate refresh tokens** - ZAuth handles this automatically

---

## Examples

See complete examples in `/examples` directory:

- **Basic Authentication** - Simple login/logout flow
- **Notiphy Integration** - Full dashboard with API calls
- **Multi-tenant** - Organization-based access control
- **NestJS Backend** - API authentication with ZAuth

---

## Support

- **Documentation**: https://docs.zauth.io
- **GitHub**: https://github.com/your-org/zauth
- **Issues**: https://github.com/your-org/zauth/issues

---

## License

MIT © ZAuth Team
