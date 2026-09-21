# anti-slop v3.2.11 — vendored source record

Source repository: https://github.com/miqdadbadjuber/anti-slop  
Release: v3.2.11  
Release date: 2026-09-20  
Upstream commit: `eece033d2727b1357a996d02e3633b5f8cdffdf2`  
License: MIT (see `LICENSE` in this directory)

## Installation choice

This repository vendors the official Agent Skills folders into `.agents/skills/`.

That path is intentionally used as the shared project reference because anti-slop v3.2.11 documents that GitHub Copilot reads it and the v3.2.11 release notes state Codex also walks `.agents/skills/` from the working directory. We do not duplicate the same skill names into `.codex/skills/`, avoiding multiple copies drifting out of sync.

## Imported upstream blobs

- `skills/antislop/SKILL.md` — `1320ada70bc65f55139e36b8e1d78eca8bf9460b`
- `skills/antislop-ui/SKILL.md` — `b263e8a4df7456d23183a183710c7c71ad393ee0`
- `skills/antislop-copywriting/SKILL.md` — `9020bba21099e2dbbc64f6e40d481e4e82e5cd06`
- `skills/antislop-human/SKILL.md` — `028795128b9ddb3cdf9ff44373ddd553ed6596a0`
- `skills/antislop-human/contrast-check.py` — `4c936939d47474e9e5e0c6888f7552fef8891e0b`
- `skills/antislop-human/contrast-mcp.py` — `fe83ec378e846f5ac219cc0b0563a1efc087b6db`
- `skills/antislop-layoutmobile/SKILL.md` — `6aeaaaf2ab24a14a0faab0a787e46a745fff5c95`
- `skills/antislop-code/SKILL.md` — `3d5efdbcc7b491f2c22578e1b8d1199f98d94b9a`

## Update rule

Do not silently track upstream `main`. Update only from a named upstream release/tag, re-record the release/tag/commit/blob SHAs here, run ACMS QA, and merge through the normal Founder-controlled workflow.

The third-party skill text is vendored unchanged. ACMS-specific precedence and usage rules live in the repository-root `AGENTS.md`.
