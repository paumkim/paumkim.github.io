---
title: Model Lab
year: 2026
status: live
summary: Many models tested on the same real tasks, with loop-breaking field notes from 12-hour sessions.
---

This is self-directed practice. It is not client work and not a software product. It is what I do to learn how models actually behave on real tasks: run them, watch them fail, and write down what happened.

## Why it exists

Model cards and launch posts do not tell you how a model behaves at hour six of a real task. The Model Lab exists to close that gap with hands-on evidence: same real tasks across many models, supervised through long back-to-back sessions, sometimes twelve hours at a stretch and at multi-billion-token scale within an agreed budget.

## What gets measured

For each task and model: task success, retries and interventions, instruction and rule following, tool use and error recovery, time, and tokens and cost per successful task. Failure patterns are recorded as they happen, not reconstructed later. The verdict is by role — best for planning, best for routine steps, best for review — not a universal winner.

## The lucid loop

The hardest failure pattern in these sessions is a lucid loop. The agent knows it is stuck. It can describe the problem perfectly and describe the fix correctly. Then it repeats the failed action anyway.

Correct words are not progress, so the loop is broken by changing the situation, not by asking again:

1. Stop. Do not let the repeated attempts run on.
2. Inspect actual state — logs, diffs, tests — not the agent's summary of them.
3. Shrink the task to the smallest step that can be verified.
4. Change something real: the tool, the model, or the context.
5. Hand off or reset, then verify against the actual state.

## Model routing by role

No loyalty to any provider or model. A script first where a script works. A cheap, fast model as the default for routine steps. A strong model bounded to planning, review, and ambiguous work. Expensive frontier models are not the default for continuous, around-the-clock automation.

The [Model selection comparison](../model-comparison/) collects recorded scores in a table and an accessible radar chart. It stays empty until results are added.

## Guardrails

Authorized access only. Provider terms respected. Agreed budget caps and stopping rules before a run starts, not after it drifts. Confidentiality and NDA limits honored: what is covered stays covered, and only the agreed records are kept or shared.
