# ZAuth Next.js SDK - Quick Start

Get ZAuth authentication working in your Next.js app in **2 minutes**.

## Installation

```bash
npm install @zauth/nextjs
```

## Setup (3 files)

### 1. Environment Variables (`.env.local`)

```env
ZAUTH_CLIENT_ID=your-client-id
ZAUTH_CLIENT_SECRET=your-client-secret
ZAUTH_AUTH_URL=http://localhost:8080
ZAUTH_REDIRECT_URI=http://localhost:3000/auth/callback
```

### 2. Create ZAuth Instance (`lib/zauth.ts`)

```typescript
import { ZAuth } from "@zauth/nextjs";

export const zauth = new ZAuth({
  clientId: process.env.ZAUTH_CLIENT_ID!,
  clientSecret: process.env.ZAUTH_CLIENT_SECRET,
  authUrl: process.env.ZAUTH_AUTH_URL!,
  redirectUri: process.env.ZAUTH_REDIRECT_URI!,
});
```

### 3. Create Auth Routes

#### Login (`app/auth/login/route.ts`)

```typescript
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { zauth } from "@/lib/zauth";

export async function GET(request: NextRequest) {
  const { url, state, nonce, codeVerifier } = zauth.getAuthorizationUrl();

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

#### Callback (`app/auth/callback/route.ts`)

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

  if (!code || !state || state !== storedState || !codeVerifier) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  try {
    await zauth.handleCallback(code, codeVerifier);

    cookieStore.delete("zauth_state");
    cookieStore.delete("zauth_nonce");
    cookieStore.delete("zauth_verifier");

    return NextResponse.redirect(new URL("/dashboard", request.url));
  } catch (error) {
    console.error("Auth error:", error);
    return NextResponse.redirect(new URL("/", request.url));
  }
}
```

#### Logout (`app/auth/logout/route.ts`)

```typescript
import { NextResponse } from "next/server";
import { zauth } from "@/lib/zauth";

export async function GET() {
  await zauth.logout();
  return NextResponse.redirect(new URL("/", "http://localhost:3000"));
}
```

## Usage

### Protected Page

```typescript
// app/dashboard/page.tsx
import { zauth } from "@/lib/zauth";
import { redirect } from "next/navigation";

export default async function DashboardPage() {
  const user = await zauth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  return <h1>Welcome, {user.name}!</h1>;
}
```

### Login Button

```typescript
<a href="/auth/login">Login with ZAuth</a>
```

## That's it! 🎉

You now have secure OAuth2 authentication in your Next.js app.

For full documentation, see [README.md](./README.md)
