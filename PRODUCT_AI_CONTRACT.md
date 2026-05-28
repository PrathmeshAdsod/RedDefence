# RedDefence AI Product + AI Contract

This file is the source of truth for what RedDefence AI is supposed to be.

## Product Positioning

RedDefence AI is an AI-first Reddit moderation defence layer.

It is not a keyword filter. It is not a generic dashboard. It is not a demo-only classifier.

The product watches subreddit activity, asks an LLM to reason about each new post/comment, and then uses strict moderator-defined guardrails to decide whether to log, reply, warn, remove, or send the item to human review.

## Core Principle

AI decides. Guardrails constrain. Moderators control.

That means:

- Every moderation judgment must start with an LLM analysis.
- Guardrails never replace the LLM as the primary classifier.
- If the LLM is unavailable, RedDefence must fail closed.
- Fail closed means: log/review only, no warning, no removal, no auto-reply.
- Automatic action is allowed only when the AI decision, confidence, policy mode, thresholds, and safety rules all agree.

## What Happens For Every New Comment/Post

1. Devvit trigger receives the new comment or post.
2. RedDefence loads the current subreddit policy.
3. RedDefence sends the content and context to the configured AI provider.
4. The AI must return strict JSON:

```json
{
  "risk_score": 0,
  "confidence": 0.0,
  "category": "string",
  "matched_rule": "string",
  "recommended_action": "monitor | review | warn | remove | remove_and_warn | answer_rule_question",
  "evidence": ["short evidence string"],
  "safe_warning_reply": "polite warning text",
  "needs_human_review": true
}
```

5. RedDefence validates the JSON.
6. Strict guardrails check the AI output.
7. RedDefence combines AI decision with non-decision signals like duplicate clustering and thread context.
8. Action engine checks mode and thresholds.
9. Audit log is written.
10. Rollback remains available for every reversible action.

## AI Provider Rule

Configured AI provider is primary.

Recommended Gemini live-demo configuration:

- Provider: `gemini`
- Model: `gemini-2.5-flash-lite`
- Endpoint: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent`

Current provider order:

1. Configured provider from Settings or Devvit/env.
2. Secondary configured provider if a second key exists.
3. If no AI provider returns a valid decision, mark the item as `ai_unavailable`.

There is no fake fallback moderation decision.

## Strict Guardrails

Guardrails are constraints around AI, not a backup classifier.

They are allowed to:

- Validate the AI JSON schema.
- Block unsupported actions.
- Block permanent bans.
- Block auto-answering toxic complaints as rule questions.
- Block auto-action when AI confidence is too low.
- Enforce policy mode.
- Enforce thresholds.
- Enforce warning cooldowns.
- Require rollback/audit evidence for all actions.
- Fail closed when AI is unavailable.

They are not allowed to:

- Replace the LLM score with keyword scoring.
- Auto-remove when AI is unavailable.
- Auto-warn when AI is unavailable.
- Auto-reply when AI answer generation is unavailable.
- Invent evidence.
- Infer personal identity or sensitive traits.

## Why RedDefence Removes A Comment

RedDefence removes content only when all of these are true:

- Current mode is `Autopilot` or `Emergency Shield`.
- AI returned a high-risk moderation decision.
- Risk score is at or above the configured auto-remove threshold.
- Confidence is high enough.
- Category is not `rule_question`.
- The action is reversible.
- Audit log can be written.

Removal is never based only on words, regex, or duplicate matching.

## Why RedDefence Warns A User

RedDefence warns only when:

- Current mode is `Warn`, `Autopilot`, or `Emergency Shield`.
- AI decision crosses the warning threshold.
- The content is not a rule question.
- The same user/category warning is not inside cooldown.
- The warning text comes from the AI decision or a reviewed safe template.
- Audit log is written.

Warnings should be polite, specific, and non-punitive.

## Why RedDefence Replies To Rule Questions

RedDefence replies when:

- AI detects a real moderation/rule question.
- The comment is not abusive.
- Risk score is below the warning threshold.
- Confidence is above the rule-question auto-reply threshold.
- AI generates the reply text.
- Current mode is not `Observe`.

If AI cannot generate the answer, RedDefence drafts/reviews only.

## Duplicate Swarms

Duplicate detection is a context signal, not the primary judge.

It can:

- Identify repeated comments.
- Group users and content into clusters.
- Raise thread or queue priority.
- Support AI context and moderator review.

It must not:

- Remove content without an AI decision and policy permission.
- Replace LLM analysis.

## Risky Users

Risky user profiles are subreddit-scoped moderation summaries.

They are not permanent social scores.

They must include:

- Evidence-based risk reasons.
- Warnings/removals/duplicates.
- Positive signals.
- Suggested action.
- Trusted mark support.

They must not include:

- Cross-subreddit tracking.
- Identity inference.
- Sensitive attribute inference.
- Permanent labels about a person.

## Modes

Observe:
AI analyzes and logs. No auto action.

Assist:
AI analyzes, recommends, drafts. No auto action.

Warn:
AI can auto-warn medium/high-risk users within thresholds.

Autopilot:
AI can auto-remove only high-confidence content above threshold.

Emergency Shield:
Temporary strict mode. AI can warn/remove more aggressively, but only inside thresholds, confidence checks, audit logs, and rollback.

## Fail Closed Behavior

If AI provider is missing, times out, returns invalid JSON, or fails:

- Store `ai_unavailable`.
- Set confidence to `0`.
- Do not remove.
- Do not warn.
- Do not auto-reply.
- Put item in review/audit so moderators know AI was unavailable.

This is important: no fallback moderation.

## Current Implementation Notes

The app currently implements:

- Devvit trigger pipeline for new posts/comments.
- Gemini/OpenAI server-side AI calls.
- Strict JSON validation for moderation decisions.
- Policy-based action engine.
- AI-generated warning reply storage.
- AI-first rule-question detection and answer generation.
- Duplicate swarm clustering as a context signal.
- User risk summaries.
- Thread risk summaries.
- Audit log and rollback.
- Ask RedDefence assistant.
- Policy Lab thresholds/modes.
- Light/dark minimalist UI.

## Product Promise

RedDefence AI should feel like:

“The AI is actively defending the subreddit, but it is bounded by strict mod-controlled rules, transparent evidence, and reversible actions.”

It should never feel like:

“A keyword script guessed something and pretended to be AI.”
