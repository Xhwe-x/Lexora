---
name: Lexora Apple Glass
description: Approved task-first Apple-inspired web refinement
---

<!-- SEED: user-approved target, not an assertion that the incumbent implementation already conforms. Extract actual tokens and components after implementation. -->

# Design System: Lexora

## Overview

Quiet Apple-like product UI. Design variance 3, motion intensity 3, density 4.
Preserve the product and navigation. No marketing hero, uniform feature tiles,
nested cards, decorative eyebrows, looping motion or ornamental arrows.

## Colors

One blue accent: #0071E3 light, #0A84FF dark for links/icons/focus. Solid action
buttons always use #0071E3 with white text. Canvas #F5F5F7/#000000; content
#FFFFFF/#1C1C1E; secondary surface #F2F2F7/#2C2C2E; text #1D1D1F/#F5F5F7;
secondary text #6E6E73/#98989D. Green and orange are semantic status tints, not
competing brand colors. Red is only for destructive actions.

## Typography

Use the user-approved Apple system font stack. Page title 34/40, section 22/28,
body 17/26, secondary 15/22, caption 13/18. Practice prompts 28-34px. No bundled
SF font files. Tabular numerals. Preserve Reader's explicit font preference.

## Layout

Stable desktop sidebar, single-column mobile and existing bottom navigation.
Home is a compact left-aligned practice setup, not a hero. Practice uses a centered
prompt/input axis; mobile keyboard space takes priority over vertical whitespace.
Use a 4px spacing scale. Core controls remain available at 320px.

## Elevation & Depth

Glass is a control layer only: navigation, toolbars, overlays and the practice
input panel shell. Inputs, prompts, answers, word cards, articles and rows stay
solid. At most three visible backdrop-filter surfaces, never stacked at a point.
Overlays use a plain scrim and make underlying glass solid.

## Shapes

Panels 24-28px, content containers 16-20px, controls 12-14px, segmented shells
999px. Do not give every component the same border, shadow and fill.

## Components

Converge on ui/Button and existing GlassSelect/SegmentedControl/Modal. Segmented
selection is a neutral sliding surface, not a colored button. Keep all filter
values and existing confirm/cancel execution boundaries. Hide sentence slots and
live character grading visually without changing submitted grading or IME logic.

## Do's and Don'ts

- Do implement no-blur, reduced-transparency, increased-contrast and forced-colors fallbacks.
- Do use 100ms press, 200ms state changes and 300-350ms panels with restrained easing.
- Do retain text/icons in submitted feedback and polite announcements.
- Don't put backdrop-filter on repeated content or animate layout/filter properties.
- Don't claim contrast, physical keyboard or performance checks not actually run.

