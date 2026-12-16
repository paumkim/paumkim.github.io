---
title: One radius scale beats per-component corners
date: 2026-12-15
tag: TIL
summary: "Rounding is a system decision: change the tokens, not each component."
---

Every rounded corner on this site reads from four tokens in `src/shared/styles/global.css`: `--radius-sm`, `--radius-md`, `--radius-lg`, and `--radius-pill`. Tightening all four made every button, chip, card and the prompt bar less round in one edit, without touching a single component.

The lesson: when a visual property repeats, find its single source before editing the copies.
