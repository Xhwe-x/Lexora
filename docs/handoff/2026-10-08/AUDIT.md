# Lexora UI audit — 2026-10-08

## Scope and evidence

This is a source-and-browser handoff, not a source-code fix. Browser observations below were supplied by the primary browser audit, captured in the current IAB source session (4181); this worker did not independently recapture them. The eight generated UI screenshots are copied from `.impeccable/review/current-ui-oct8/`; desktop-video samples were intentionally excluded as privacy/noise.

| Step | Evidence | Confirmed observation | Assessment |
| --- | --- | --- | --- |
| 1. Home | [01-home-2560.jpg](screenshots/01-home-2560.jpg) | At 2560×1440, `.mainArea` x=272, width=2274, `maxWidth=none`, padding 36/44/76; `.typingHome` x=316, width=780. | **Needs layout adjustment**: inner task content is compact and left-oriented within a very broad Home canvas. |
| 2. Word question | [02-word-duplicate-input.jpg](screenshots/02-word-duplicate-input.jpg) | At 1280×800, surface width=640px and input font=17px; both slots and a text input are visible. | **Needs fix**: the visual slots duplicate the editable-input affordance. |
| 3. Word correct feedback | [03-word-correct.jpg](screenshots/03-word-correct.jpg) | For *ability*, correct feedback shows “词 + 释义”; no English example or SpeechButton was present. Exiting before Continue left core progress at 0/10 because grading feedback was still pending. | **Partial feedback**. Do not delete `completedCore=0`: that is consistent with pending feedback. |
| 4. Review manual resume | [04-review-manual-resume.jpg](screenshots/04-review-manual-resume.jpg) | Review labels a manual snapshot “上次复习还没有结束”. | **Needs fix**: manual reason is being presented as if it were a resumable scheduled review. |
| 5. Sentence question | [05-sentence-question.jpg](screenshots/05-sentence-question.jpg) | The first Chinese question shows 0/6 with a full-sentence input. | **Functional**. |
| 6. Sentence correct | [06-sentence-correct.jpg](screenshots/06-sentence-correct.jpg) | Submitting “I study English every day.” succeeds, shows 1/6, and keeps Next visible at 1280×800. | **Functional**. |
| 7. Sentence analysis | [07-sentence-analysis.jpg](screenshots/07-sentence-analysis.jpg) | This sentence's four chunks render as a vertical list; Next falls below the 1280×800 viewport. Six fixed sentences have static analysis data in source. | **Needs layout/content follow-up**. Static labels are not evidence of independent human review. |
| 8. Sentence mobile | [08-sentence-mobile.jpg](screenshots/08-sentence-mobile.jpg) | At 390×844, sentence 2’s input and submit are visible and document scroll width is 390 (no horizontal overflow). | **Functional mobile layout**. This was not a real IME/keyboard test. |

## Facts, inferences, and unknowns

### Captured screens in flow order

1. Home — layout needs adjustment.

![Home at 2560px](screenshots/01-home-2560.jpg)

2. Word input — duplicate visual input needs correction.

![Word input](screenshots/02-word-duplicate-input.jpg)

3. Word correct — result works; example and pronunciation are missing.

![Word correct feedback](screenshots/03-word-correct.jpg)

4. Review — manual practice is misclassified in the resume copy.

![Review resume](screenshots/04-review-manual-resume.jpg)

5. Sentence question — functional.

![Sentence question](screenshots/05-sentence-question.jpg)

6. Sentence correct — functional, with Next visible.

![Sentence correct feedback](screenshots/06-sentence-correct.jpg)

7. Sentence analysis — long vertical presentation pushes Next below the fold.

![Sentence analysis](screenshots/07-sentence-analysis.jpg)

8. Mobile sentence — no horizontal overflow; real keyboard remains unverified.

![Mobile sentence](screenshots/08-sentence-mobile.jpg)

**Confirmed facts**

- The active Home rule is `src/styles/shell.css:4`: `.appShell--home .mainArea { max-width: none; }`. `home-glass.css` is not imported by `src/styles/index.css`, so its 1400px declaration is inactive.
- The source has one real `<input>` in word mode plus the visual slot layer (`src/components/typing/TypingSurface.tsx:25-46`).
- `review` can be initiated with a manual reason; it is not a second persisted SRS model (`src/App.tsx:138-166`, `src/features/words/scheduler.ts:186-207`).
- The current scheduler has no separate weight/hint/reveal API. A proposed mapping is not an implementation claim.
- The 76-word source has dictionary part-of-speech candidates where available; a dictionary POS is not sentence grammar such as subject/predicate/object. There are no verified human annotations for all 76 entries.
- Focused test evidence supplied by the test worker: 33/33 tests across five files passed today. No current full verify/build was rerun because artifacts only changed; the prior 311-pass result is not a current rerun.

**Reasonable inferences**

- Keep one real editable control; remove or redesign the duplicate slots rather than hiding the native field with `opacity: 0`. That avoids IME, caret, selection, and forced-colors regressions.
- Focused reading/typing width variants layered onto the shared shell are preferable to imposing a generic 1120px “paper” cap.
- Live correctness, first-letter, and answer-length signals should be framed as assistance, not independent recall.
- Move the current speaker/key-toggle control into an appropriately named preference if it does not provide actual speech output.

**Not confirmed**

- Audio, autoplay behavior, browser/device volume, and real IME keyboard behavior were not verified; no “heard” claim is made.
- This review is not a full WCAG or performance benchmark. Relevant contrast thresholds for future checks are [WCAG 2.2 SC 1.4.3](https://www.w3.org/TR/WCAG22/#contrast-minimum) (4.5:1 normal text) and [SC 1.4.11](https://www.w3.org/TR/WCAG22/#non-text-contrast) (3:1 non-text UI components); disabled controls are exempt under the latter criterion.

## Recommended order

1. Correct the Home layout using shared-shell plus focused reading/typing width variants; preserve the existing Apple-oriented tokens rather than introducing a new slate brand.
2. Retain exactly one real editable input for word practice and make its affordance unambiguous.
3. Add pronunciation and complete the feedback path (example and explicit state) before considering AI or a larger dataset.
4. Separate the manual-review reason from resumable scheduled review copy.
5. Rework sentence-analysis layout; do not manufacture grammatical roles from dictionary POS.

## Credits and artifact checks

Contributors: `current_layout_audit` (layout/session evidence), `current_typing_audit` (input/audio/SRS evidence), `current_dictionary_export` (stack/data/source evidence), `audit_handoff_export` (artifacts), `current_typing_checks` (33 focused tests), and the primary browser audit/orchestrator (captures and integrated review).

Artifacts: eight generated UI images under `screenshots/`, `words-76.json`, `PARAMETERS.md`, and `code-excerpts.md`. JSON was parsed and compared directly against the current TypeScript export (76 records, 76 unique IDs, required raw source fields, exact record equality). No source, test, lockfile, settings, commit, or push operation was performed.

