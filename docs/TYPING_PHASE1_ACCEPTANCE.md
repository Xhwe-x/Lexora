# Typing Phase 1 Acceptance Record

Date: 2026-10-11. This record is bounded to the approved Stage 1 typing experience. It is not approval for Phase 2 grammar review, six-level hints, SRS mapping, ECDICT, AI, or practice packs.

## STATUS

**PARTIAL — code and automated acceptance pass; device acceptance remains open.** Phase 2 must wait for the user's Stage 1 acceptance.

## CHANGED FILES

- Production: `src/components/typing/typingSounds.ts`, `typingKeySound.ts`, `usePracticePreferences.ts`, `PracticeControls.tsx`, `TypingSoundPreview.tsx`, `WordTypingInput.tsx`, `WordPracticeFeedback.tsx`, `TypingSurface.tsx`, and `GuidedSentenceInput.tsx`; `src/components/exercise/ClozeExercise.tsx`, `TypingExercise.tsx`, and `ExerciseShell.tsx`; `src/pages/LearnSession.tsx`, `TypingSentences.tsx`; `src/lib/speech.ts`; `src/features/backup/index.ts`; and `src/styles/typing.css`, `session.css`, `base.css`, and `my.css`.
- Tests: `src/App.manualPractice.test.tsx`; `src/components/typing/typingSounds.test.ts`, `typingKeySound.test.ts`, `usePracticePreferences.test.tsx`, `PracticeControls.test.tsx`, `TypingSoundPreview.test.tsx`, `WordTypingInput.test.tsx`, `WordPracticeFeedback.test.tsx`, `TypingSurface.test.tsx`, and `GuidedSentenceInput.test.tsx`; `src/components/exercise/ExerciseAndPlacement.test.tsx`; `src/pages/LearnSession.test.tsx` and `TypingSentences.test.tsx`; `src/lib/speech.test.ts`; and `src/features/backup/index.test.ts`.
- Documentation: `README.md`, `MANIFEST.md`, this record, and only the accepted Chromium IAB JPEGs in `docs/screenshots/typing-phase1/`.

This list is limited to Phase 1. Other pre-existing dirty learning/SRS work is neither claimed here nor reversed.

## CONFIRMED FACTS

- The 76 word targets are ASCII letters only; no target is non-letter.
- The word surface uses one real editable native input with opaque glyphs; the decorative background cells are not a mirrored input. The actual input background is transparent.
- Three local Web Audio key sounds and their key-down policies are present; no remote sound asset is used.
- Practice preferences use a reserved non-modal drawer: desktop side panel and narrow-screen lower panel.
- Existing manual correct/wrong/choice retry behavior remains outside SRS; retries remain available.
- The optional UI-preference key is `lexora.practice.ui.v1`. Its new optional fields remain backward compatible and do not change SRS or learning data in Phase 1.
- The six sentence lessons are distinct from the six static example analyses. Those analyses remain unreviewed examples, not validated grammar conclusions.
- The header/top gap/buttons/scrollbar-gutter and centered My page were retained as approved Stage 1 constraints.

## IMPLEMENTATION

The responsive typing surface measures the native font metrics and uses an empty `aria-hidden` 1ch probe with `ResizeObserver` (and window-resize handling) to calculate slot width in pixels. Its normal responsive fallback remains the same native input. Inputs longer than 32 characters, non-alpha content, IME composition, or a mid-caret position render zero decorative cells while preserving the raw value; no `maxLength` is imposed. The final CSS sets a 44 px minimum height on `.practiceSwitch` and `.practiceRadios label`; the existing radio styling already uses 44 px.

The preference drawer is non-modal. At 1280 px desktop width it occupies the reserved `x=76..836` and panel `x=912..1232` regions without overlap; at narrow widths it moves below the stage rather than becoming a fixed floating dock.

## VISUAL VERIFICATION

Accepted screenshots were captured in real IAB Chromium, not Chrome or Edge:

- `accepted-word-focused-desktop.jpg` — focused desktop word surface; native input client/scroll widths are both 599 px, `scrollLeft=0`; 58 px slots plus 8 px gap match the measured approximately 66 px glyph/spacing advance.
- `accepted-dock-desktop.jpg` — final desktop reserved preference panel after the 44 px floor; `clientHeight=551` and `scrollHeight=551`.
- `accepted-word-focused-mobile390.jpg` — 390 px word input: 37.198 px slots + 8 px gap; measured text advance is approximately 45.188 px; `scrollLeft=0`.
- `accepted-word-dark-desktop.jpg` — real 1280 × 800 dark capture; the native input remains opaque (`rgb(245,245,247)`), `scrollLeft=0`, with 58 px slots and 8 px gaps. One visible backdrop-filter is present.
- `accepted-sheet-mobile390.jpg` — final 390 × 844 narrow-screen panel below the stage after the 44 px floor; whole-page height is 1094 px, and panel `clientHeight=543` equals `scrollHeight=543`.
- `accepted-native-mobile320.jpg` — 320 × 700, seven-character native fallback with zero decorative cells and page width 305 px (no horizontal overflow).
- `final-sentence-result-desktop.jpg` — direct sentence host result state; close returns focus to Next.
- `final-my-desktop.jpg` — My page remains centered at 1280 px (`x=316`, width 890.67 px).

The surface accepted an untruncated 2080-character raw value with zero decorative cells and no page overflow. Earlier pre-floor tablet and short-viewport checks confirmed no panel overlap and the intended scroll constraints; they are not presented as final 44 px dimensions. DOM checks at 1920 × 1080 and 2560 × 1440 found no horizontal overflow; the actual input stayed 598.67 px inside its focused card's 640 px maximum rather than stretching. All three production UI preview buttons were actually clicked. Audible quality, hardware keyboard behavior, and TTS quality were not confirmed.

Nominal sampled color pairs (not a whole-app worst-case certification) were: `#6E6E73/#F5F5F7` 4.66, `#6E6E73/#FFF` 5.07, `#98989D/#1C1C1E` 5.93, and `#FFF/#0071E3` 4.70.

Impeccable assisted alignment, focus, and rhythm review. Its detector returned `[]` once before the final functional correction batch; that result is not a final universal pass claim.

## TESTS

The final checks passed against the post-44px source:

- `npm run verify` — lint; domain 154; server 9; modules 12; Vitest 248 tests in 40 files; production build of 1674 modules. Total: 423 tests.
- `npx tsc -b --pretty false` — passed.
- `git diff --check` — passed, with only the reported LF/CRLF warning.

Known non-fatal output: jsdom navigation stderr and expected audio diagnostic stdout. No dependency was added. The 311-test baseline and the 2026-10-10 371-test result are historical, not the current count. The nine-combination development preview matrix is covered by automated tests but was not physically clicked in every combination during this final round.

## PERFORMANCE

The final production output reported CSS 152.27 kB (26.18 kB gzip) and JavaScript 496.08 kB (156.28 kB gzip). These are build artifacts, not runtime performance measurements.

## ACCESSIBILITY

The one-native-input design preserves the actual text field rather than exposing a cell mirror. The measurement probe is `aria-hidden`. Normal responsive behavior stays on the same input, and unsafe-to-decorate editing states fall back to native rendering. Color figures above are nominal samples only, not a complete accessibility audit.

## UNVERIFIED

- Edge/Chrome-specific acceptance, Windows 100% scaling, 125%/150% zoom, physical IME behavior, mobile keyboard behavior, TTS/listening quality, forced colors, and reduced-transparency behavior were not screenshot-verified.
- A valid full-wide visual screenshot is not available: the nominal 1920 JPEG is actually 1685 × 1080 and the nominal 2560 candidate is actually 2246 × 1440, so neither was accepted. Wide DOM behavior is verified, but full-wide visual capture remains unverified due to capture-tool clipping.
- The accepted 390 px panel capture is a normal viewport after scrolling the complete page to its end, not a fabricated full-page capture; full-page 390 capture failed.
- No universal visual-detector, complete device matrix, runtime performance, or fully reviewed grammar acceptance is claimed.

## AGENT DUTIES AND NEXT SCOPE

- `frontend_worker` implemented the Stage 1 surface and preference experience.
- `test_worker` added regressions and ran verification.
- `review_worker` independently checked requirements.
- The root agent performed browser integration.
- The root agent owns release acceptance; the documentation writer produced this bounded acceptance record.

Phase 2 remains out of scope until the user accepts Stage 1. Its proposed scope is reviewed sentence roles and six-level hints. SRS mapping requires a separate proposal and user choice; ECDICT, AI, and packs are independent future scope, not automatic Phase 2 work.
