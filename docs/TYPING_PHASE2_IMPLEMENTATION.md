# Typing Phase 2 Implementation Record

Date: 2026-10-12. This record covers the implemented six-level manual typing hints, the sentence-analysis gate, and the compact home setup layout. It does not approve human grammar content or device acceptance.

## STATUS

**IMPLEMENTED AND AUTOMATICALLY VERIFIED — human content review and real-device acceptance remain open.**

The earlier 2026-10-11 handoff described Phase 2 as pending Stage 1 device acceptance. The user subsequently authorized Phase 2 development on 2026-10-11 and continued that work on 2026-10-12. That authorization does not turn the Phase 1 device checks, the grammar drafts, or the new Phase 2 browser checks into accepted results.

## IMPLEMENTED SCOPE

Manual word-typing hints now follow this fixed order. Opening an available hint records assistance for the current item; closing the hint panel does not erase that evidence. The existing answer-reveal failure and feedback path is reused for L6. Manual practice, including retries, still records attempts but does not change `WordProgress`, SRS scheduling, queues, routing, or migrations.

| Level | Hint | Source and gate |
| --- | --- | --- |
| L1 | 词长 | Target spelling length. |
| L2 | 首字母 | Target spelling's first character. |
| L3 | 词性 | A recorded word meaning's part of speech; it is not shown automatically. |
| L4 | 搭配／语境 | A collocation or example whose target word is absent or safely masked; it must not expose the answer early. |
| L5 | 已审核例句成分 | Available only when the exact example has a valid human review record and a target-to-role annotation. Otherwise disabled with its reason. |
| L6 | 显示答案 | Existing reveal behavior, which records answer assistance and resolves as a failed attempt. |

The assistance vocabulary now includes `part-of-speech`, `context`, and `sentence-role`, after the original four kinds. Existing stored evidence remains compatible; malformed legacy metadata is accepted only when the complete evidence shape and its result-consistency rules are valid. A later item with the same word ID resets current-item assistance by item ID, so it does not inherit evidence from the preceding occurrence.

## SENTENCE-ANALYSIS CONTRACT AND CONTENT BOUNDARY

`SentenceAnalysis` stores spans and targets using character half-open ranges: `[start, end)`. A span must reproduce its exact `text` from the sentence. A target identifies `wordId`, its exact occurrence range, and its containing `roleId`.

`getReviewedAnalysis` exposes an analysis only when all of these hold:

- `reviewed` is exactly `true`, and the expected sentence matches exactly.
- A non-empty reviewer identifier and a parseable review date are present.
- Every span has a unique ID, valid role kind, non-empty exact text, and a valid in-sentence range.
- When targets exist, every target has a valid range and references a containing declared role.

The six fixed sentence analyses and the six example analyses are deliberately draft data with `reviewed: false`. No reviewer or review date was fabricated. Therefore they cannot show grammar labels or make L5 available. This is a content-quality gate, not a claim that the drafts are human-reviewed grammatical conclusions.

## SCREENSHOT AND LAYOUT EVIDENCE

The home practice setup now uses a 760 px centered content axis. Its word controls occupy the available width with a 180 px count control; below 620 px the controls stack, and at 300 px the week row wraps. The shell and page behavior were not changed.

| Screenshot | Actual JPEG dimensions | Confirmed evidence and boundary |
| --- | --- | --- |
| [`home-desktop.jpg`](screenshots/typing-phase2/home-desktop.jpg) | 1265 × 791 | Requested at 1280 × 800. DOM reported a 760 px home card, 710.67 px controls width, and `scrollWidth === clientWidth === 1265`; no horizontal page overflow at capture. |
| [`word-hints-desktop.jpg`](screenshots/typing-phase2/word-hints-desktop.jpg) | 1265 × 712 | Default 1280 × 720 desktop viewport. A normal viewport capture that covers the word input and L1–L3 only; it is not a full-page image. |
| [`word-input-mobile390.jpg`](screenshots/typing-phase2/word-input-mobile390.jpg) | 375 × 812 | 390 × 844 mobile viewport capture. `innerWidth` was 390; document `clientWidth` and `scrollWidth` were both 375, and input width was 309.33 px, with no horizontal overflow. |
| [`word-hints-mobile390.jpg`](screenshots/typing-phase2/word-hints-mobile390.jpg) | 375 × 812 | 390 × 844 mobile viewport after normal whole-page scrolling. It shows L1–L6 and the disabled L5 reason; it is not a stitched or full-page capture. |

The desktop hints interaction actually opened L3 and exposed the accessible value “名词”; it actually opened L4 and exposed “搭配：_____ to do sth”, without the complete target word. In the 1280 × 720 scenario, the input top was unchanged when the hints were closed or open (`326.1458435058594`, delta `0`), placing hints after the input without moving it. The mobile six-level flow is reachable by ordinary page scrolling, and its L5 explanation states that human proofreading is incomplete.

These are IAB Chromium desktop-web-viewport checks only. A full-page capture attempt failed and is not accepted as evidence. No current 320 px, 300 px, or 2560 px screenshot/DOM matrix is claimed, and none of the captures certifies a physical device, Chrome, or Edge.

## AUTOMATED VERIFICATION

The final recorded checks included the final metadata guard and hint placement:

| Check | Result |
| --- | --- |
| `npm.cmd test -- src/pages/LearnSession.test.tsx` | PASS — 14/14 |
| `npm.cmd run verify` | PASS — lint; domain 157; server 9; modules 12; Vitest 266 tests in 44 files; TypeScript build and Vite production build (1,678 modules) |
| Total tests | 444 |
| `git diff --check` | PASS; only existing LF/CRLF warnings |

The production build emitted a non-fatal chunk-size warning above 500 kB. It is not runtime performance evidence.

## OPEN ACCEPTANCE ITEMS

- The twelve sentence analyses require real human linguistic review before any may be marked reviewed or used for sentence-role hints.
- Final Chrome and Edge checks at the user-reported 100% browser and Windows scaling are not recorded for this phase.
- Physical IME and keyboard behavior, mobile virtual-keyboard behavior, typing-sound listening quality, and TTS quality remain unverified.
- The browser scenario did not submit an answer. Correct/wrong behavior, legacy metadata recovery, and the manual no-SRS guarantee are supported by the recorded App/UI/domain automated tests, rather than by a browser submission in this capture round.
- The current evidence does not add a 320 px, 300 px, or 2560 px visual/DOM acceptance matrix. The failed full-page screenshot attempt is not a pass.
- This report does not certify a complete accessibility matrix, runtime performance, all browser zoom levels, forced colors, or reduced-transparency behavior.

## AGENT RESPONSIBILITIES

- `phase2_domain` implemented the sentence-analysis and evidence contracts.
- `phase2_frontend` implemented the gated hints, manual typing integration, disabled states, and home layout adjustment.
- `phase1_baseline_check` supplied compatibility and verification evidence.
- `phase2_annotation_research` assessed the content boundary and did not grant human approval.
- `phase2_review` independently reviewed the integrated implementation and reported ACCEPT with no remaining required code changes; it did not run tests.
- The primary agent integrated the work and supplied the browser evidence. This documentation update records only the evidence above.
