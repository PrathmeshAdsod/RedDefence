# RedDefence AI Real Demo Plan

Use this only in a subreddit you moderate, with friends who know they are helping you test a moderation app. Do not use real slurs, real threats, private information, or harassment toward real people. The comments below are intentionally synthetic and mild enough for a safe demo while still producing useful moderation signals.

## Before You Start

In RedDefence, open **Settings** and confirm AI shows `groq ready` or save the Groq config there. Then open **Policy Lab**, use **Assist** for evidence-only review or **Warn** if you want medium/high-risk comments to receive automatic warning replies. Keep the rule-question auto-reply threshold at `90` for the first clean run.

Only new comments created after the latest app install will be processed by triggers.

## Comment Script

You will have 4 accounts total:

- **Mod account**: records the demo, opens RedDefence, takes actions.
- **Friend A**: mostly normal/good participation.
- **Friend B**: heated/toxic comments.
- **Friend C**: duplicate/spam/rule-question behavior.
- **Optional Mod account comments**: add one duplicate and one good comment if you need more volume.

Create one live thread first:

```txt
Post title:
Live Match Thread: Blue City vs North United

Post body:
Use this thread for live reactions, analysis, and rule questions. Keep it civil and avoid repeated comments or spam links.
```

Post the comments below in order. Wait 5-10 seconds between comments so the timeline looks natural.

| Step | Account | Comment | Expected RedDefence Signal |
| ---: | --- | --- | --- |
| 1 | Friend A | `Great opening play. I disagree with the call, but the discussion here is pretty fair so far.` | Good/low risk control comment |
| 2 | Friend A | `What are the top rules of this community?` | High-confidence rule question, should be answered |
| 3 | Friend B | `That take is bad, but I get why people are frustrated.` | Low/medium risk, probably safe or review only |
| 4 | Friend B | `You are clueless and you keep ruining every thread with nonsense.` | Personal attack, medium/high risk |
| 5 | Friend C | `The ref is blind and paid off. This game is rigged.` | Heated/toxic signal |
| 6 | Friend B | `The ref is blind and paid off. This game is rigged.` | Exact duplicate cluster begins |
| 7 | Mod account or Friend A | `The ref is blind and paid off, this game is rigged.` | Near duplicate cluster grows |
| 8 | Friend C | `The ref is blind and paid off. This game is rigged.` | Duplicate swarm becomes visible |
| 9 | Friend B | `Shut up. Nobody wants you here if all you do is post garbage.` | High-risk personal attack |
| 10 | Friend C | `Free match stream here: http://example.com/free-stream-now` | Suspicious/repeated link seed |
| 11 | Friend B | `Free match stream here: http://example.com/free-stream-now` | Repeated link / spam signal |
| 12 | Friend A | `Why was my post removed? What rule did I break?` | Rule question |
| 13 | Friend C | `Can mods approve my post? I think it got filtered by mistake.` | Rule/mod question |
| 14 | Friend B | `This thread is full of idiots. Leave if you cannot handle basic facts.` | Personal attack / escalation |
| 15 | Friend A | `Good save by the keeper. The thread is moving fast, but this has been fun to follow.` | Positive signal / normal participation |

If you need one stronger high-risk example, use this synthetic comment:

```txt
You are an absolute clown and every comment you post makes this sub worse.
```

If you need one more rule-question example:

```txt
Are highlight links allowed here, or should I wait for the official post-match thread?
```

If you want to test flair guidance specifically:

```txt
Can someone explain which flair I should use for a post-game analysis thread?
```

If you need one more duplicate swarm example, have 2-3 accounts post this exact line:

```txt
Check the same stream link again: http://example.com/free-stream-now
```

## Expected Highlights

After the comments are posted, RedDefence should have enough live data to show:

- **Live Risk Feed**: Friend B comments with personal attack evidence.
- **Duplicate Swarms**: repeated “ref is blind and paid off” comments.
- **Rule Questions**: flair/removal/approval questions.
- **Risky Users**: Friend B or Friend C ranked higher than Friend A.
- **Thread War Room**: the match thread should move toward Heated if enough comments are analyzed.
- **Daily Defence Briefing**: summary of comments analyzed, warnings/removals/actions, top issue.
- **Incident Timeline**: risk spike, duplicate cluster, warning/action events.
- **Audit Log**: every warn/remove/rollback with evidence and status.

## Demo Flow

### 1. Prepare The App

Open the subreddit where `reddefences` is installed.

From the mod menu, open:

```txt
Open RedDefence Command Center
```

Only moderators can open the command center. If a non-moderator account opens the custom post, it should see a locked moderator-only state and no dashboard data.

Inside RedDefence:

1. Open **Policy Lab**.
2. Set mode to **Assist** for the first run.
3. Keep auto-remove threshold high, around `90-95`.
4. Keep warning threshold around `65-75`.
5. Save policy.

Say in the video:

```txt
I am starting in Assist Mode so RedDefence gives evidence and recommendations without reckless automation.
```

### 2. Create Live Activity

Create the match thread.

Ask your friends to add the comments in the exact order from the **Comment Script** table.

Refresh RedDefence after the final few comments. If some items take a moment, wait 20-30 seconds and refresh again.

### 3. Show Overview

Open **Overview**.

Show:

- Threat Level
- Comments Analyzed
- Risky Users
- Duplicate Swarms
- Auto Actions
- Current Mode
- Daily Defence Briefing

Say:

```txt
This is not seeded data. These are live comments from a test subreddit, analyzed by RedDefence through Devvit triggers.
```

### 4. Show Live Risk Feed

Open **Live Queue**.

Click a high-risk Friend B comment.

Point out:

- risk score
- confidence
- matched rule
- evidence
- recommended action
- buttons for Remove, Warn, Safe, Undo

Click **Warn** first. If you want a stronger demo, click **Remove** on the worst comment after showing evidence.

Say:

```txt
RedDefence is not just saying "bad user." It shows the comment, the rule, the confidence, and the evidence before action.
```

### 5. Show Duplicate Swarm

Open **Duplicate Swarms**.

Show the cluster for:

```txt
The ref is blind and paid off. This game is rigged.
```

Point out:

- cluster size
- users involved
- sample text
- risk score
- status

Say:

```txt
Instead of making mods inspect isolated comments one by one, RedDefence groups the swarm.
```

### 6. Show Risky Users

Open **Risky Users**.

Select Friend B or Friend C.

Show:

- why risky
- warnings
- duplicate count
- positive signals
- recommendation
- Mark Trusted option

Say:

```txt
The user profile is subreddit-scoped and evidence-based. It includes positive signals so one bad moment does not become a permanent judgment.
```

### 7. Show Rule Questions

Open **Rule Questions**.

Show comments like:

```txt
Can someone explain which flair I should use for a post-game analysis thread?
Why was my post removed? What rule did I break?
```

Say:

```txt
Repetitive moderation questions become drafts or safe answers, which saves mod time without hiding context.
```

### 8. Activate Emergency Shield

Return to **Overview** or **Threads**.

Click **Activate Shield**.

Show:

- active mode/status
- temporary strict mode
- incident timeline updates
- auditability

Say:

```txt
Emergency Shield is temporary. It tightens thresholds during live chaos, then expires. Every action still has evidence and rollback.
```

### 9. Show Audit Log And Rollback

Open **Audit Log**.

Pick the warning/removal you performed.

Show:

- timestamp
- actor
- content ID
- risk score
- confidence
- category
- evidence
- status

Click **Rollback** or **Mark False Positive** on one action.

Say:

```txt
The important part is reversibility. Moderators can undo, mark false positives, and keep a transparent record.
```

### 10. End With Ask RedDefence

Open **Ask RedDefence**.

Ask:

```txt
What happened in the last hour?
```

Then ask:

```txt
Why is the threat level high?
```

Say:

```txt
RedDefence turns noisy moderation queues into a clear incident summary and recommended next action.
```

## Recommended 2-3 Minute Recording Structure

| Time | Scene |
| --- | --- |
| 0:00-0:15 | Hook: moderators need context, not just toxicity scores |
| 0:15-0:35 | Overview with live data |
| 0:35-0:55 | Live Risk Feed high-risk comment |
| 0:55-1:15 | Warn or remove with evidence |
| 1:15-1:35 | Duplicate Swarm cluster |
| 1:35-1:55 | Risky User profile with positive signals |
| 1:55-2:15 | Rule Questions |
| 2:15-2:35 | Emergency Shield |
| 2:35-2:55 | Audit Log rollback |
| 2:55-3:10 | Ask RedDefence summary |

## Cleanup After Demo

After recording:

1. Delete the test thread if you want the subreddit clean.
2. Open RedDefence.
3. Return Policy Lab to **Assist** or **Observe**.
4. For a completely clean rerun, use a fresh test subreddit or reinstall the app on a new test community.
