# R6 Companion Personality + Guide UX

Founder runtime evidence:
1. Fifi Gemini-first responded adequately but felt too formal and canonical personality was diluted.
2. Canonical relationship familiarity should remain available, but not surface early or steer the conversation there.
3. Guide examples appeared as blank/light pills in runtime screenshot.
4. Guide examples should send immediately when tapped.
5. Fifi without Gemini must answer identity/self-introduction directly.

Implemented:
- Canonical warmth/style reinforcement in Gemini Worker persona and memory-context instruction.
- Conversation-stage gate from recent Fifi turns: early = style/personality only; settled = subtle familiarity/relationship memory when contextually relevant.
- Protected Identity remains browser + Worker enforced.
- Local Generic identity fast-path.
- Guide code wrappers replaced with dedicated visible text span plus hard contrast CSS.
- Guide tap invokes the existing sendMessage pipeline directly, preserving action confirmation/Risk Gate behavior.

Runtime QA remains Founder-led after deploy.
