# 0.1.0 engineering candidate

Local candidate only. No deployed endpoint, submission or publication is claimed.

- Added MCP Streamable HTTP and OAuth Authorization Code with PKCE S256, per-account consent, scopes, opaque tokens, refresh rotation and connection revocation.
- Added a module registry with 18 native application adapters and input/output contracts. Three System Maintainer read tools follow live permissions; one is founder-only.
- Added SQLite Durable Object token/state storage, encrypted upstream sessions, metadata audits, rate limits and serialized/idempotent connector writes for personal Thalamus favorites.
- Added consent/connection management UI, staging configuration with separate storage and client-safe runtime staging config, CI, capability inventory and a local engineering review-kit builder.
- Updated Wrangler/Miniflare development tooling to resolve reported dependency vulnerabilities. The complete npm audit reports zero findings at validation time.
- Local-only data, unimplemented NeuroScribe editing and high-risk remote mutation adapters remain unavailable. No new device data transfer is enabled.
- Original Supabase access-session expiry ends the grant; reconnect rather than retaining a user's Supabase refresh token.

Two historical regression harnesses retain their reproduced baseline failures. Real-account staging, deployed load/rollback checks, publisher legal approval and official platform review are outstanding.
