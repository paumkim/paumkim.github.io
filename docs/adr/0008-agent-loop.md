# 0008 — Agent loop

- Status: Accepted

## Context

The Prompt bar answered from a fixed decision cascade. The objective requires the
assistant to be driven by the agent–environment loop (an MDP): observe state, pick
an action by policy, receive reward from the environment, move to the next state,
and improve the policy from experience.

## Decision

Model the Prompt bar conversation as an explicit Agent loop in
`src/shared/prompt/loop.ts`:

- **State** `s_t`: the prompt, its topic, turn count, topics seen, last action,
  and the reward summary derived from the transcript.
- **Action** `a_t`: a grounded reply kind (answer, follow-up, recall, link,
  tool, calc, script, time, here, smalltalk, greet, repeat, fallback) chosen by
  policy over the viable grounded resolvers.
- **Reward** `r_{t+1}`: inferred from the next user turn (satisfaction, repeat,
  rephrase after fallback, same-topic continuation, topic change).
- **Policy** `π(a|s)`: value estimates replayed from the transcript transitions.
  No hidden store; the transcript is the experience, so the policy develops as
  the conversation grows.
- **Trace**: each turn records state, reward, policy, chosen action, and the
  transition, so the loop is visible in the chat.

Grounded resolvers remain the source of facts. The loop chooses and adapts; it
does not invent content.

## Consequences

- Longer conversations produce more transitions and a policy shaped by more
  evidence.
- The loop is deterministic and testable (pure functions over the transcript).
- New action kinds or reward signals are added in `loop.ts` without growing the
  resolver modules.
