---
title: goal-loop
year: 2026
status: live
summary: Workspace generator that turns a spec into a bounded task loop with rules and docs in milliseconds.
link: https://github.com/paumkim/goal-loop
---

## Problem

Starting agent work from zero wastes the first part of every session. Rules, docs, a spec, and a task loop have to be written by hand, in slightly different shapes, before any real work begins. An agent that starts in a vague workspace stays vague.

## Built

goal-loop generates that workspace. Project rules, docs, a spec, and a task loop, in the right shape, before any work begins. I don't start from zero. The workspace is created in milliseconds, and I open my agent CLI in the directory and the work can start immediately.

## How it works

Every project begins with the same structure, so I can move between them without re-learning the setup each time. Rules say how work is done here. Docs hold what matters. The spec says what is being built. The task loop turns the spec into steps an agent can carry out and another agent can check.

## Limits & next

This is a workspace generator, not an agent and not a judge. It sets up the room; it does not do the work or verify it. Next is tighter checks between the spec, the task loop, and the tests, so a bad setup is caught at generation time instead of mid-session.
