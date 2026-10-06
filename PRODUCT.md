# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Chinese-speaking adult English learners using phones and computers for short,
focused daily practice. They value continuous keyboard input and clear feedback.

## Product Purpose

Lexora supports active recall from Chinese clues through English typing. Reading,
vocabulary browsing, guided daily learning and scheduled review support that task.

## Operating Context

React 19, TypeScript, Vite 6 and Tailwind CSS 4 without Preflight coexist with
handwritten CSS. Core use is local-first; an account, AI API and sync service are
not prerequisites. Learning state is stored per browser origin.

## Capabilities and Constraints

- Word typing reuses the existing session queue, retry and validated persistence.
- Six fixed-target sentence lessons use in-memory practice state.
- Preserve grading, IME input, retry, SRS, data schemas and primary navigation.
- Do not add UI dependencies or claim native Apple rendering on the web.
- This redesign remains local until the user explicitly authorizes another upload.

## Brand Commitments

The user approved an Apple Liquid Glass-inspired web interface: quiet, precise,
readable and task-led. The signature is the Chinese prompt, English input and
in-place submitted feedback, not marketing sections.

## Product Principles

- Make the next practice action immediately findable.
- Keep continuous input undistracted.
- Explain reference differences without diagnosing the learner's cognition.
- Preserve local-first behavior and existing learning data.

## Accessibility & Inclusion

Readable light/dark appearances, visible keyboard focus, 44px touch targets,
320px responsive layouts, IME support and user preference fallbacks are required.

