# Reader Search Evidence Highlight 001

## Goal

When Reader search finds a page, visually highlight the sentence/fragment that caused the match instead of only reporting the page number.

## Behavior

- Search continues to use the existing PDF text layer.
- Matching remains evidence-based: the highlighted text comes from the PDF text content that satisfied the query.
- The sentence containing the match is selected as the evidence span.
- If a sentence is abnormally long, highlighting is bounded to nearby text items around the match.
- Highlight is painted only on the visible canvas after the clean cached page bitmap is copied.
- Render-cache bitmaps remain unmodified.
- The Reader scrolls the stage to bring the highlighted sentence into view.
- Typing a new query clears the old highlight and repaints from the clean cached page.

## Visual treatment

- translucent yellow highlight;
- merged into line-level bands when adjacent PDF text items share a line;
- no permanent mutation to the PDF or offline copy.

## Non-scope

This change does not introduce a second search engine, vector database, or external AI call. It highlights the text evidence produced by the existing Reader search path.

## Regression contract

Browser benchmark verifies:
- a synthetic PDF query finds the expected sentence;
- evidence text is exposed in Reader state;
- at least one highlight rectangle is painted;
- status reports that the sentence is highlighted.
