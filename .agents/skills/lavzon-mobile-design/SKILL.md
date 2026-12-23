---
name: lavzon-mobile-design
description: Maintain ЛавBerries's Russian-language visual system and mobile web quality. Use when building or reviewing ЛавBerries screens, components, navigation, gift cards, wallet or wheel.
---

# ЛавBerries на мобильных устройствах

Read [the design rules](references/design-rules.md) and the project DESIGN.md before changing UI. Inspect the affected components and API contracts. Preserve server-side pricing, balances, permissions and wheel outcomes.

Design at 320–430 px first. Verify 768, 1024 and 1440 px as well. Use semantic controls, visible focus, Russian labels and safe-area padding. Keep navigation and dialogs usable with a keyboard and reduced motion.

After changes, run the frontend build and browser tests. Capture and inspect the affected views at phone, tablet and desktop sizes. Fix clipping, overlap and horizontal page overflow, then repeat the checks. Report any checks that could not run.
