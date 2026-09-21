# Arbor Vitae / ACMS Agent Entry Contract

Project Finalisasi Website ACMS remains the central source of truth. Founder decisions, verified production behavior, actual code, database/RLS evidence, privacy requirements, and project protocols take precedence over any third-party agent skill.

<!-- antislop:start -->
## antislop v3.2.11 — mandatory pre-update gate

Founder decision (2026-09-21): anti-slop is installed as a project reference and MUST be read before any update work. Default usage mode for implementation is **DURING** unless the Founder explicitly requests an AFTER/audit-only pass.

Before changing code, UI, copy, responsive layout, accessibility-facing behavior, or code comments:

1. Read `.agents/skills/antislop/SKILL.md` first.
2. Load the task-specific skill(s):
   - UI / visual: `.agents/skills/antislop-ui/SKILL.md`
   - Copy & text: `.agents/skills/antislop-copywriting/SKILL.md`
   - Human usability / contrast / keyboard / states: `.agents/skills/antislop-human/SKILL.md`
   - Mobile / responsive: `.agents/skills/antislop-layoutmobile/SKILL.md`
   - Code comments: `.agents/skills/antislop-code/SKILL.md`
3. For mixed frontend work, read core + UI + human + layoutmobile; add copywriting when visible text changes.
4. Apply anti-slop as a filter, not as permission to redesign. Preserve working features and ACMS identity.
5. Run the relevant anti-slop Delivery Gate together with ACMS regression gates before merge/deploy.

### ACMS precedence and safeguards

Anti-slop MUST NOT override:
- Founder decisions or explicit product direction.
- Evidence-before-assumption and preserve-working-features rules.
- Owner-blind privacy, RLS, encryption, auth, Supabase/Neon security, or data isolation.
- Existing functional contracts, IDs, event listeners, API bindings, print behavior, mobile/desktop behavior, or Cloudflare deployment constraints.
- The requirement for Founder approval on important product changes.

If an anti-slop recommendation conflicts with verified ACMS behavior or a Founder decision, record the conflict and follow ACMS governance.

Installed source: `miqdadbadjuber/anti-slop` release `v3.2.11`, upstream commit `eece033d2727b1357a996d02e3633b5f8cdffdf2`, MIT License.
<!-- antislop:end -->
