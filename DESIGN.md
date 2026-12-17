# DESIGN

This project's design identity: one page, kept current. The machine form is `design/tokens.css`; assets live in `design/`.

Read `.agents/skills/design-identity/SKILL.md` before changing anything here.

## Identity card

- Name: <project name>
- One line: <what it does, for whom>
- Mark: <wordmark | monogram | symbol>; concept: <one line>
- Personality: <three adjectives>
- Voice: <do say> / <never say>
- Audience: <who reads or uses this>

## Surfaces

<web UI | docs | CLI | slides | library>. The identity shows up in <list the real surfaces>.

## Palette

Warm paper, near-black ink, one muted gray, structural rules. Values live in `design/tokens.css`, which `global.css` imports; the table below restates them.

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| bg (`--paper`) | #fafaf7 | #131312 | page |
| surface | #ffffff | #1e1d1b | cards, inputs |
| surface-2 | #f1efe9 | #26231f | hover, inset panels |
| ink | #161616 | #eceae4 | body text |
| muted (`--gray`) | #555550 | #a9a59c | hints, metadata |
| line (`--rule`) | #a09d92 | #555149 | hairlines |
| line-strong | #83837a | #716c64 | structural borders, hover |
| selection | #e7e7df | #33322d | text selection |
| prompt-surface | #ffffff | #1e1d1b | Prompt bar |
| prompt-muted | #555550 | #a9a59c | Prompt bar hints |
| prompt-line | #7d7d74 | #7a766d | Prompt bar borders |
| prompt-line-strong | #555550 | #969087 | Prompt bar focus |

No accent fill and no status color ship in the theme today: hierarchy comes from ink, weight and underline. Add one only when a surface needs it, with the reason recorded here.

## Typography

| Role | Family | Weight | Size | Use |
| --- | --- | --- | --- | --- |
| display | body sans | 650 | `clamp(1.8rem, 6.4vw, 2.75rem)` hero, `clamp(1.75rem, 5vw, 2.125rem)` h1 | headings |
| body | system sans | 400 | 1.0625rem | prose, labels |
| small | system sans | 400 | 0.9375rem | nav, footer, summaries |
| meta | system sans | 400 | 0.875rem / 0.8125rem | metadata, labels |
| mono | system mono | 400 | 0.75-0.8125rem | code, data, tags |

One family for headings and body; the mono face only for data. Measure: 44rem base, 58rem at 64rem, 68rem at 100rem. Line height: 1.65 body, 1.15 headings. Sizes are literal in the stylesheets today: the scale is not tokenized yet.

## Space, shape, motion

- Spacing: 4px grid in practice (0.25rem to 4rem), literal in the stylesheets; no space tokens yet.
- Radii: 2 / 4 / 6 / 8 / 12px (`--radius-sm` to `--radius-xl`); controls and chips use md to pill, cards use lg, the Prompt bar's floating layers use xl.
- Elevation: borders before shadows; only the Prompt bar floats, with its own shadow.
- Motion: `--ease-out` (with an ease-out fallback), 120/180/280ms for UI, 900ms for the page play; respect reduced motion.
- Theme switch: one screen-level cross-fade at `--theme-fade-duration` (280ms). The View Transitions API paints it when available; without it, the same duration transitions the properties that can interpolate. Nothing recolors on its own schedule, so no element paints the new palette early.

## Icons and illustration

- Icon family: <Lucide | Heroicons | custom>, stroke <1.5>, sizes 16/20/24.
- Illustration: <none | one line style | diagrams only>. Never mix styles.

## Components

- Button: primary (accent), secondary (surface + line), ghost. One primary per view.
- Input: surface, line, focus ring; error text in danger plus an icon.
- Card: surface, line, radius. No shadow unless it floats.
- Nav: one active state, accent underline or soft fill.
- Empty state: one line, one action, optional mark.
- Error: what happened, what to do, one voice.

## Accessibility floor

4.5:1 text, 3:1 large text and UI; visible focus; keyboard reachable; no color-only signals; reduced motion; 200% zoom without loss.

## Assets

```
design/
  tokens.css        the values
public/
  favicon.svg       the icon
  social-card.svg   the share card
```

There is no separate mark file: the wordmark is set in type.

## Decisions

| Date | Decision | Why | Reversed by |
| --- | --- | --- | --- |
| | starter identity adopted | no identity existed yet | a recorded replacement |
| 2026-12-16 | token sheet reconciled with the shipped theme and imported by `global.css` | the sheet was stale and unread, so changing it did nothing | a new token layer or a different stylesheet entry |
| 2026-12-17 | theme switch is one viewport cross-fade, and the content dock ramps with a mask instead of a paper gradient | the gradient snapped to the new paper mid-fade and stamped a dark bar over the still-light page; the bar's surfaces now alias the shared palette instead of declaring a second one | one animation per element, or a background-image gradient in the dock |

## Anti-patterns

Project-specific never list: <...>.
