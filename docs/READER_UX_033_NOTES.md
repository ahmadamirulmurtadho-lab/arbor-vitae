# Reader UX 033

The first-page loading component adapts Aarzoo's [Animated Cat Loader](https://github.com/withaarzoo/Animated-Cat-Loader). Its README states MIT and explicitly permits use and modification. At the 2026-10-03 audit, root contained README.md, index.html, and style.css, with no LICENSE file. This attribution preserves the stated origin; a complete upstream license file could not be verified. No global reset or body rules were copied. Component styles and animation are namespaced and reduced-motion disables looping.

Native text uses the existing PDF.js 5.6.205 `TextLayer`, created after canvas render, using the displayed page viewport. Mozilla's [text-layer CSS](https://github.com/mozilla/pdf.js/blob/v5.6.205/web/text_layer_builder.css) is the compatibility reference (Apache-2.0). Browser selection/copy is available for native text; scan-only pages do not become selectable through this change. Existing OCR extraction remains.

Zoom clamp minimum is 25%; opening zoom and fit defaults are unchanged. The early toolbar action is named Simpan Offline, and an action during first-page loading is queued until first paint. A first-page failure retains the safe book ID and exposes retry/back with offline controls still available. Error messages continue to hide private locators.

Important changes: TEXT-005 native TextLayer with cancel/clear on navigation; UX-PDF-003 loader/error retry; ACCESS-007 motion/selection; CACHE-PDF-002 background work yields to offline action. Rollback by reverting the Reader JS/CSS and the Reader shell markup/version references as one change. No schema/auth/storage permission change.
