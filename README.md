# AMORA

AMORA is a premium adults-only social and dating platform built around intention, privacy, and trust. It is the continued evolution of the original MIAMORA project: the Supabase-backed feature surface is preserved, while the interface and application structure have been rebuilt as a modern, responsive product.

## What is included

- 18+ age-gated authentication with sign-up, sign-in, password recovery, and TOTP MFA
- Profile creation, discoverability controls, privacy settings, and verification status
- Discovery with compatibility signals, search, filters, card and grid views
- Connections, requests, matching, and conversation starters
- Private one-to-one messaging with realtime updates
- Invitation-only private rooms with chat, presence, member management, and voice/video call architecture
- Calls screen with live WebRTC signaling and defensive permission handling
- Notifications, safety reporting, blocking, and moderation
- Subscription plans with Paystack checkout/verification hooks and membership management
- Referral / Invite & Earn workflows
- Profile analytics, account settings, and an operations console for admins
- Legal center for Terms, Privacy, Community Rules, and 18+ Safety Policy
- Full demo preview workspace that works without backend credentials

AMORA does not facilitate, arrange, advertise, or sell sexual services. Safety, consent, privacy, and moderation are core product requirements.

## Project structure

```text
src/
  App.jsx                  App bootstrap, auth/session orchestration, screen routing
  main.jsx                 React entry point
  styles.css               AMORA design system and responsive styles
  webrtc.js                Media call/signaling helper
  lib/
    supabase.js            Supabase client and configuration check
  data/
    demo.js                Seeded preview data and legal copy
  components/
    AppShell.jsx           Authenticated navigation shell
    Public.jsx             Landing, auth modal, legal center, MFA/recovery gates
    ui.jsx                 Shared UI primitives
  screens/
    Home.jsx Discover.jsx Connections.jsx Messages.jsx Rooms.jsx
    Notifications.jsx Calls.jsx Subscription.jsx Referrals.jsx
    Profile.jsx Safety.jsx AccountSettings.jsx Admin.jsx Analytics.jsx
supabase/migrations/       Existing backend schema and billing migrations
```

## Local setup

```bash
npm install
cp .env.example .env
# add your Supabase URL and publishable key to .env
npm run dev
```

If Supabase variables are not present, the app still runs and the **Preview the app** action opens a fully interactive local demo workspace.

## Environment variables

```text
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-sb-publishable-key
VITE_AMORA_ICE_SERVERS=[]
```

## Build

```bash
npm run build
npm run preview
```

The production build is a static Vite bundle suitable for Cloudflare Pages. Deployment is connected to the GitHub `main` branch of `klicklane-hub/amora`.
