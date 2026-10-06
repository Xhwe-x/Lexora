# Lexora · Typing-first learning

## Product direction

Typing vocabulary is the main action on Home. Vocabulary, Reader, Review, the
guided daily plan and My remain available as supporting destinations.

The implementation uses Chinese clues, hidden English word slots, keyboard
entry, and a reference sentence with an explanation after submission. It uses
the application's existing local content.

## Direction contract

- **Thesis:** one focused typing task, reached directly from Home.
- **World:** existing cool blue Lexora tokens, quiet sky/mint ambience, Liquid
  Glass navigation and controls, solid question and input surfaces.
- **Story:** select word or sentence practice, type from a Chinese clue, check,
  inspect feedback, continue; missed items return after intervening tasks.
- **First viewport:** concise heading and theme control, primary mode/config
  area and typing CTA, then lower-weight supporting links.
- **Form:** keyboard-led product interface based on the user's video reference;
  no generated design comp or new visual identity.
- **Finish:** real desktop/mobile/light/dark inspection, behavior regression
  tests, integrated verify, and a fresh review of material findings.

## Learning integration

Word typing reuses `LearnSession` in review/manual mode, including the existing
retry queue, feedback, review events and validated active-session snapshots.
It can be opened without Placement. A pending active session is resumed before
starting a replacement. Correct manual practice does not promote long-term SRS
intervals; failures retain the scheduler's existing short-review behavior.
Guided daily learning and scheduled review continue to handle spaced learning.

The word catalogue is filtered by All/A1/A2/B1 and divided into 5/10/20-item
groups. `getTypingPool` preserves source order and removes duplicate IDs. Group
navigation reaches the complete filtered catalogue, including a shorter final
group. Changing difficulty or group size returns to group one. Home previews
the same group App launches; it reports the actual item count rather than the
requested maximum.

Sentence typing uses the six curated `sentenceLessons` and normalized fixed
target matching. Alternative translations are presented as a difference from
the target, not diagnosed as invalid English. Each core sentence has at most
one later retry; retries do not enlarge the core progress denominator. Sentence
practice does not mark Daily complete or emit word SRS events. Its state is
in memory and restarts on refresh; word-session restore remains persisted.

## UI implementation

- Tailwind v4 is compiled by `@tailwindcss/vite`.
- Preflight is omitted to preserve the incumbent CSS behavior.
- Locally owned shadcn/ui-style Button uses Radix Slot, CVA, `clsx` and
  `tailwind-merge`; existing Modal, GlassSelect and SegmentedControl are reused.
- ThemeToggle changes the root appearance for this browser session.
- Theme selection is not stored; refreshing returns to the system preference.
- Native controlled input supports ordinary editing, paste and composition.
  The decorative slots are hidden from assistive technology.
- Questions and input fields are solid in both appearances. Dark setup controls
  have separate translucent surfaces and readable text. Mobile heading and stage
  spacing keep the main CTA above the floating navigation dock at 390×844.
- Sentence progress animates `transform: scaleX`, not layout width. Reduced
  motion rules cover word and sentence typing; non-blur and reduced-transparency
  fallbacks retain the active theme.

## References

Interaction research consulted only official upstream sources:

- [QWERTY Learner](https://github.com/RealKai42/qwerty-learner)
- [Typing Word](https://github.com/0-0-a/typing-word)
- [Monkeytype](https://github.com/monkeytypegame/monkeytype)

No upstream implementation or dictionary content was copied. These projects
are GPLv3; Lexora's feature was implemented within its current components.

Setup references:

- [Tailwind with Vite](https://tailwindcss.com/docs/installation/using-vite)
- [Tailwind Preflight opt-out](https://tailwindcss.com/docs/preflight)
- [shadcn/ui Vite setup](https://ui.shadcn.com/docs/installation/vite)
- [shadcn/ui Tailwind v4 / React 19](https://ui.shadcn.com/docs/tailwind-v4)

## Verification

Final check on 2026-10-06: `npm run verify` exited 0 after the final CSS fixes.
It executed lint, 145 domain tests, 9 server tests, 12 module tests, 53 Vitest
tests in 15 files, and the TypeScript/Vite build (1,655 transformed modules).
There is no separate typecheck script; build runs `tsc -b` before Vite.

New coverage includes direct launch without Placement, active-session resume,
group boundaries/reset/deduplication, IME and empty-input guards, Enter-to-next
focus, bounded sentence retry/core progress, and the existing word retry path.
Baseline verify had 42 UI tests. An intermediate run exposed an intermittent
GlassSelect test failure; its isolated rerun and the final full runs passed.

Visual inspection covered desktop/mobile Home, word input, sentence input and
dark submitted feedback, including an open custom dropdown. No horizontal
overflow was found in sentence practice at viewport widths 1440, 1280, 1024,
768, 430, 390 and 320. Home and word screenshots cover desktop and 390-wide
layouts. These are viewport checks, not physical-device or GPU performance
measurements.

Final real-browser captures:

- [Home desktop](screenshots/typing-primary/final/desktop.jpg)
- [Home mobile](screenshots/typing-primary/final/mobile.jpg)
- [Home dark](screenshots/typing-primary/final/home-dark.jpg)
- [Dark dropdown open](screenshots/typing-primary/final/home-dropdown-dark.jpg)
- [Word dark desktop](screenshots/typing-primary/final/word-dark.jpg)
- [Word dark mobile](screenshots/typing-primary/final/word-mobile-dark.jpg)
- [Sentence desktop](screenshots/typing-primary/final/sentence-desktop.jpg)
- [Sentence mobile](screenshots/typing-primary/final/sentence-mobile.jpg)
- [Sentence dark feedback](screenshots/typing-primary/final/sentence-dark-feedback.jpg)

The baseline JPEG captures are local comparison artifacts and are not part of
the public release evidence.

## Dependency security and remaining boundaries

`source-map-js` was narrowly updated to 1.2.2 for GHSA-68fv-2mgg-jv7q. The
lockfile and installed dependency tree were rechecked, and
`npm audit --omit=dev` reports zero vulnerabilities. Full audit still reports
five development-only findings (2 critical, 2 high, 1 moderate), involving the
Vitest/ESLint/JSDOM toolchain. They were not broadly upgraded in this feature.
Development and test services should not be publicly exposed.

Physical mobile keyboards, Safari/iOS, screen-reader behavior, GPU frame rate,
and unsupported-backdrop/reduced-motion environment simulation were not tested.
Fallback and reduced-motion CSS exist, but this is not a full WCAG certification.
Sentence state remains in memory; word-session restore remains persisted. No
learning algorithm, SRS schema, sync schema, or auxiliary-page data was migrated.

## Changed implementation files

- Entry/integration: `src/App.tsx`, `src/pages/Home.tsx`,
  `src/pages/LearnSession.tsx`, `src/features/typing/pool.ts`.
- Typing surfaces: `src/components/exercise/TypingExercise.tsx`,
  `src/components/typing/TypingSurface.tsx`, `src/pages/TypingSentences.tsx`.
- UI setup: `src/components/common/ThemeToggle.tsx`,
  `src/components/ui/button.tsx`, `src/lib/utils.ts`, `components.json`.
- Styling/build: `src/styles/typing.css`, `src/styles/tailwind.css`,
  `src/styles/index.css`, `vite.config.ts`, `package.json`, `package-lock.json`.
- Tests: `src/pages/Home.test.tsx`, `src/pages/LearnSession.test.tsx`,
  `src/pages/TypingSentences.test.tsx`,
  `src/components/exercise/ExerciseAndPlacement.test.tsx`,
  `src/components/typing/TypingSurface.test.tsx`,
  `src/features/typing/pool.test.ts`.

Existing dirty-tree changes outside this feature were retained. The
implementation stage performed no reset, clean, broad restore, or automatic
commit; the later public upload is explicitly user-authorized.
