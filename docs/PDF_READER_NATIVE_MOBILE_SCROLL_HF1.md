# REL-PDF-040-HF1 — Native Mobile Continuous Scroll Fix

Date: 2026-10-05

## Founder production evidence

- `BUG-PDF-040-001`: native continuous vertical scroll failed Founder production QA.
- `BUG-PDF-040-002`: real mobile-phone scrolling failed Founder production QA.
- Production before hotfix: main `2737a609c9407ce9ec37a588eea31f1a4b01f188`, Cloudflare version `ad67ddc9-9b9c-41b7-9f90-ee9ed9eee31b`.
- Immediate rollback baseline retained: `b5b178f52051874f715e88323253d56f14659253`.

## Verified root-cause candidate

Reader preferences persist under `arbor-vitae.document-reader.027`. Before HF1, a previously saved `flowMode: "horizontal"` was restored at startup and reused when an Encephalon library book opened. The library-reading UI hides the flow selector, so a production browser carrying that older preference could remain trapped in horizontal/page-navigation behavior even though Reader 040's fresh-profile automated tests defaulted to vertical.

This explains why synthetic/fresh-browser continuous-scroll tests passed while the Founder production profile did not prove native vertical behavior.

## Incremental fix

- Library books force `flowMode="vertical"` for the duration of the library-reading session.
- The user's standalone Reader preference is preserved and restored after the library book closes; HF1 does not overwrite the saved preference.
- Continuous mobile stage keeps browser-native pan scrolling and adds WebKit momentum-scroll hardening without implementing custom touch page navigation.
- No changes to OPFS/offline storage, PDF.js, Auth, RLS, database, source delivery, Companion, hosting, or Cloudflare configuration.

## Regression test

`tests/PDF_CONTINUOUS_SCROLL_040_browser.cjs` now starts each profile with a persisted horizontal preference. Opening a library book must still enter vertical continuous mode, native wheel/touch must remain unconsumed, and closing the library book must restore the pre-library standalone preference.

Required before merge/deploy:
1. exact-head Arbor Vitae CI/CD PASS;
2. exact-head Document Reader benchmark PASS if triggered;
3. exact-head ARCH-LB05 PASS if triggered;
4. no merge/deploy until Founder separately authorizes release of the hotfix;
5. after deployment, Founder re-tests native vertical scrolling on the same real mobile device/profile that failed production QA.

## Rollback

If HF1 regresses Reader behavior, revert the HF1 merge or restore the pre-hotfix production commit `2737a609c9407ce9ec37a588eea31f1a4b01f188` through the existing GitHub → Cloudflare pipeline.
