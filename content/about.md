I am Pau Kim. I am completely starting my career, and I am building it around AI agents: how to set them up, how to supervise them, and how to stop them when they get stuck.

I am looking for a junior automation role, small pilot projects, and authorized model-testing work. I have no old jobs to list. What I have is sustained hands-on work with agents, and a habit of writing down what actually happened.

## What I have actually done

- Built goal-loop, which generates a ready agent workspace — project rules, docs, a spec, and a task loop — in milliseconds.
- Built this site. It is static Astro, and the Prompt bar in the footer answers locally. No model, no backend.
- Run sustained agent sessions, back to back, for long stretches. I supervise the work, correct the agent, and keep pushing until the task is done or the approach changes.
- Tested many models on the same real tasks. I have no loyalty to any provider or model. I choose by task role and cost.

## How I choose models

A script first. If a deterministic script can do the job, no model is needed.

If a model is needed, the default is cheap and fast. A strong model is used in a bounded way: planning, review, and ambiguous work where judgment matters.

Expensive frontier models are not the default for continuous, around-the-clock automation. Every run gets budget and step caps, and a fallback when a cap is hit. The goal is a task completed within an agreed budget, not the strongest model on every step.

## The hardest failure pattern

The hardest pattern to break is a lucid loop. The agent knows it is stuck. It can describe the problem and describe the fix correctly. Then it repeats the failed action anyway.

Correct words are not progress. I break the loop with a sequence:

1. Stop. Do not let the repeated attempts run on.
2. Inspect actual state: logs, diffs, and tests, not the agent's summary of them.
3. Shrink the task to the smallest step that can be verified.
4. Change something real: the tool, the model, or the context.
5. Hand off or reset, then verify the result against the actual state.

## Currently

Building and testing. Open to authorized early-access model testing, junior automation roles, and small bounded pilot projects.

## Contact

[paukim.portfolio@gmail.com](mailto:paukim.portfolio@gmail.com) · [GitHub](https://github.com/paumkim)
