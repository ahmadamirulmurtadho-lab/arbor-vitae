# Fifi/Fafa Gemini-First R3 — 2026-08-18

Status: RAPID CANDIDATE / NOT DEPLOYED / FOUNDER RUNTIME QA REQUIRED.

Scope:
- Gemini menjadi reasoning layer pertama untuk Fifi dan Fafa saat consent aktif dan provider ready.
- Fifi tetap mempertahankan ACMS Generic sebagai local fallback.
- Persona/memory context tetap dikirim sebagai context; recent conversation ikut menjaga kontinuitas.
- Gemini memperoleh tool surface ACMS aktif untuk finance, page/chart, transaction, Treasury, balances, categories, recurring, calendar/reminder, focus, Podomoro, report, navigation, update/delete reversible, period controls, dan Undo.
- Mutation tidak boleh self-confirm oleh model: browser ACMS menyimpan pending action dan hanya user turn berikutnya yang dapat mengonfirmasi.
- Navigation/read/explicit low-risk actions dapat berjalan langsung.
- Tidak ada arbitrary DOM/JavaScript execution, credential access, RLS change, DB schema change, atau service-role exposure.

Founder runtime priorities:
1. Fifi + Gemini baca saldo dan konteks.
2. Fifi catat transaksi.
3. Fafa catat transaksi.
4. Fifi/Fafa buka tab yang diminta.
5. Memory/konteks antar-turn.
