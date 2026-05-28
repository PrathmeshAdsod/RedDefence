# Project Overview

**RedDefence AI** is a Devvit-native moderation command center for Reddit communities.

Tagline: **Defend your subreddit before chaos spreads.**

RedDefence helps moderators detect toxic content, duplicate swarms, risky users, repeated rule questions, and thread-level chaos. It then recommends or performs safe actions with risk score, confidence, matched rule, evidence, audit logs, and rollback.

The product is built for the **Best New Mod Tool** category of the Reddit Mod Tools Hackathon.

# Problem

Reddit moderators face more than individual bad comments:

- Toxic comments and personal attacks during heated moments.
- Duplicate spam and copypasta swarms across active threads.
- Raids or live-event chaos where context changes minute by minute.
- Repetitive questions about removals, flair, links, warnings, and rules.
- Overloaded queues that force mods to make decisions without summaries.
- Lack of user/context intelligence that is fair, subreddit-scoped, and reversible.

# Solution

RedDefence gives moderators:

- **Defence Command Center** for a fast, premium overview of subreddit risk.
- **Toxicity Shield** with AI-first scoring, Gemini/OpenAI support, and strict fail-closed guardrails.
- **Duplicate Swarm Detection** for exact, normalized, near-duplicate, and link patterns.
- **Risky User Profiles** with negative signals, positive signals, and scoped recommendations.
- **Thread War Room** to see which discussions are stable, heated, or under attack.
- **Rule Question Responder** to answer repeated moderation questions safely.
- **Policy Lab** for Observe, Assist, Warn, Autopilot, and Emergency Shield modes.
- **Daily Defence Briefing** so mods understand what happened without reading every item.
- **Incident Timeline** that turns live chaos into a useful sequence of events.
- **Audit Log + Rollback** so every automated action is transparent and reversible.
- **Ask RedDefence** for quick operational answers grounded in stored summaries and logs.

# Impact

RedDefence can save moderator time while making automation safer:

- Reduces queue overload by prioritizing risky content with evidence.
- Helps small mod teams handle live-event surges.
- Makes duplicate/copy-paste attacks visible as clusters, not isolated comments.
- Gives moderators summaries and next-best actions instead of raw noise.
- Builds trust with configurable thresholds, Shadow Mode Preview, and rollback.
- Keeps user risk profiles fair by including positive signals and limiting scope to one subreddit.

# Demo Flow

1. Open the RedDefence custom post and enter the Defence Command Center.
2. Use real test accounts/friends to create normal comments, heated comments, repeated comments, and rule questions.
3. Show high-risk content in the Live Queue with score, confidence, rule, evidence, and recommended action.
4. Remove or warn, then show the audit entry.
5. Open Duplicate Swarms and show repeated-comment clusters.
6. Open a Risky User Profile and show positive signals.
7. Open Rule Questions and show the answer/draft.
8. Open Incident Timeline to show what happened.
9. Open Policy Lab and explain modes, thresholds, and Shadow Mode Preview.
10. Activate Emergency Shield for 30 minutes.
11. Open Audit Log and roll back an action.

# Safety

RedDefence is designed for moderator control:

- No automatic permanent bans.
- No cross-subreddit tracking.
- No private identity or sensitive attribute inference.
- No hidden punishment.
- Confidence thresholds are configurable.
- Default mode is Assist, not Autopilot.
- Shadow Mode Preview shows what automation would do before stricter modes are enabled.
- Every action records risk score, confidence, matched rule, evidence, actor, and status.
- Rollback and false-positive handling are first-class.
- Warnings include cooldown logic to prevent spam.

# What Makes It Unique

- It is not just a toxicity classifier. It is a complete community defence layer.
- It operates at the incident level: threads, swarms, users, summaries, and timelines.
- Risky user profiles include positive signals and moderator trust marks.
- Duplicate swarms are grouped as clusters with users, sample text, size, risk, and status.
- Ask RedDefence answers operational moderator questions from stored context.
- Real testing mode works with a small group of friends or test accounts.

# Built With

- Reddit Devvit Web
- TypeScript
- React
- Vite
- Tailwind CSS
- Hono-style Devvit server routes
- Devvit Redis
- Devvit triggers
- Server-side AI provider integration with Gemini/OpenAI support and strict fail-closed guardrails
