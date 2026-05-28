# RedDefence AI

> Defend your subreddit before chaos spreads.

**RedDefence AI** is a Devvit-native community defence system for Reddit moderators. It helps detect toxic content, duplicate swarms, risky users, rule confusion, and thread-level chaos, then supports safe automated actions with evidence, summaries, audit logs, and rollback.

Built for the **Devpost Reddit Mod Tools Hackathon - Best New Mod Tool** category.

## Problem

Moderators do not just fight isolated bad comments. They fight fast-moving threads, copy-paste swarms, repeated rule confusion, and queues that lose context. Existing tooling often shows raw reports without explaining what changed, who is escalating, or what action is safe.

## Solution

RedDefence AI gives moderators a premium command center inside Reddit:

- **Defence Command Center** with threat level, current mode, live queue, risky users, threads, duplicate swarms, briefing, and incident timeline.
- **Toxicity Shield** with strict JSON AI classification, Gemini/OpenAI support, and fail-closed guardrails when provider access is unavailable.
- **Duplicate Swarm Detector** for exact duplicates, normalized duplicates, repeated links, and near-duplicate clusters.
- **Risky User Profiles** that are subreddit-scoped, evidence-based, and include positive signals.
- **Thread War Room** that groups active threads by stability, heat, and attack risk.
- **Rule Question Auto-Responder** for repeated moderation questions and flair/link/removal confusion.
- **Policy Lab** for Observe, Assist, Warn, Autopilot, and Emergency Shield modes.
- **Daily Defence Briefing** that summarizes what happened instead of dumping raw noise.
- **Audit Log + Rollback** so every action has evidence, confidence, rule match, actor, status, and reversal path.
- **Ask RedDefence** for quick answers like "What happened in the last hour?" or "Why is threat level high?"
- **Live Testing Mode** for real subreddit checks with friends or test accounts.
- **Moderator-only access**: the subreddit menu is moderator-only, the splash screen checks moderator status, and all dashboard/action APIs reject non-moderators.

## Safety Philosophy

RedDefence follows one rule:

> Autonomous when confidence is high. Assistive when context is unclear. Transparent everywhere.

Hard safety constraints:

- No automatic permanent bans.
- No cross-subreddit tracking.
- No private identity or sensitive attribute inference.
- No hidden punishment.
- No irreversible actions.
- No auto-removal below configured thresholds.
- No repeated warning spam; warnings have cooldown logic.
- Every automated action writes an audit log and supports rollback.
- Dashboard data, queues, policy controls, and action endpoints are visible only to moderators of the installed subreddit.

## Architecture

```txt
reddefence-ai/
  devvit.json
  src/
    client/
      components/
      pages/
      lib/
    server/
      routes/
      services/
      storage/
      core/
    shared/
      types.ts
  README.md
  SETUP.md
  SUBMISSION.md
  DEMO_SCRIPT.md
  .env.example
```

Frontend:

- React 19
- Vite
- Tailwind CSS
- lucide-react icons
- Devvit Web post entrypoints

Backend:

- Devvit Web server routes with Hono
- Devvit Redis storage
- Devvit triggers for new posts and comments
- Server-side AI fetch only, with Gemini/OpenAI support through Devvit settings or the moderator-only Settings screen
- Strict fail-closed guardrails

Core services:

- `riskEngine.ts`
- `aiClassifier.ts`
- `duplicateDetector.ts`
- `userRiskService.ts`
- `threadRiskService.ts`
- `ruleResponder.ts`
- `actionEngine.ts`
- `auditLogService.ts`
- `briefingService.ts`
- `policyService.ts`

## Live Test Flow

1. Install/playtest RedDefence on a small subreddit you moderate.
2. Open the RedDefence AI custom post.
3. Keep the app in **Assist Mode** or **Warn Mode** for first real testing.
4. Ask friends/test accounts to post normal comments, heated comments, repeated comments, and rule questions.
5. Open **Live Queue** and review risk score, confidence, matched rule, evidence, and recommended action.
6. Open **Duplicate Swarms** and show real repeated-comment clusters.
7. Open **Risky Users** and verify positive signals plus recommendation.
8. Activate **Emergency Shield** only for a temporary stress test.
9. Open **Policy Lab** and adjust thresholds.
10. Open **Audit Log** and roll back an action.

See [DEMO.md](./DEMO.md) for the full real-account comment sequence and recording flow. Use [DEMO_SCRIPT.md](./DEMO_SCRIPT.md) for the shorter voiceover outline.

## Screenshots

Add screenshots after local playtest:

- `screenshots/01-command-center.png`
- `screenshots/02-live-risk-feed.png`
- `screenshots/03-policy-lab.png`
- `screenshots/04-audit-rollback.png`

## Setup

Start with [SETUP.md](./SETUP.md). It includes exact commands, Devvit CLI setup, environment variables, install steps, live moderation testing, deployment, and troubleshooting.

## Submission Notes

See [SUBMISSION.md](./SUBMISSION.md) for the Devpost-ready project overview, impact, safety section, and what makes RedDefence unique.
