# Privacy policy draft for publisher review

This document is a technical draft, not an adopted policy. The publisher, controller identity, support contact, jurisdiction and effective date are not established here.

The connector links an Arbor Vitae account to an OAuth client selected by the user. The client receives the outputs of tools that the user grants and the account is authorized to use. Such outputs may include account status, published catalog metadata, favorites, subscription/referral/reward summaries and permitted administrative metadata. ChatGPT's own processing is governed by its applicable policies and account settings.

The server verifies the existing Supabase identity, keeps an encrypted upstream access session, and issues separate opaque connector tokens. It does not request the user's password, device encryption key or database credentials. Grants end with the original access session or earlier revocation. The user can disconnect from `/ai-connector.html` on the deployed Arbor Vitae origin.

Local-only IndexedDB data is not transferred by this implementation. No device bridge is active. Existing Arbor Vitae storage, document rights and Learning consent requirements remain applicable. The connector does not accept Learning/legal consent on the user's behalf.

With separately granted administrator scopes, authorized admins can review payment/account metadata and prepare documented changes. Operation payloads and results are encrypted in connector storage for up to 24 hours. Confirmation displays the target and current state in Arbor Vitae and requires the native unlock; passwords and unlock credentials are not sent to the AI client. Role, session, connection and action-specific permissions are checked before execution.

Connector authorization state is held in Cloudflare SQLite Durable Object storage. Pending requests expire in 10 minutes; authorization codes in 60 seconds; access tokens in at most 15 minutes; grants and refresh tokens at the original upstream expiry or eight hours, whichever is earlier. Deduplication results are retained for 24 hours. Audit metadata is retained for 30 days and excludes prompt bodies and provider credentials. Expired records are removed by an hourly cleanup alarm. Existing application records follow their existing policies and are not deleted by disconnecting a connector.

Before publication the publisher must confirm controller/processor relationships, applicable regions and international transfers, support and privacy-rights request channels, any exceptions to retention, incident handling, age/eligibility requirements and the final legal text. Do not publish claims about certification, anonymity, zero retention or compliance without evidence.
