# SETUP.md

This guide is written for someone configuring the app from scratch.

## 1. Prerequisites

Install:

- Node.js 22.2 or newer. This project was checked with Node `v24.13.0`.
- npm 10 or newer.
- A Reddit account.
- A test subreddit where you are a moderator.
- Devvit CLI access.

Check versions:

```bash
node --version
npm --version
npx devvit --version
```

## 2. Install Dependencies

From the project folder:

```bash
cd reddefence-ai
npm install
```

Run type-check:

```bash
npm run type-check
```

Build:

```bash
npm run build
```

## 3. Configure Devvit

Log in:

```bash
npx devvit login
```

The app config is in `devvit.json`.

Important fields:

```json
{
  "name": "reddefence-ai",
  "permissions": {
    "http": {
      "enable": true,
      "domains": ["api.openai.com", "generativelanguage.googleapis.com"]
    },
    "redis": true,
    "reddit": {
      "enable": true,
      "scope": "moderator"
    }
  }
}
```

If `reddefence-ai` is already taken in your Devvit account, rename the app in `devvit.json` and `package.json`.

## 4. Environment Variables And Devvit Settings

Copy the example:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Minimum local values:

```env
AI_PROVIDER=gemini
OPENAI_API_KEY=
GROQ_API_KEY=
GEMINI_API_KEY=
AI_MODEL=gemini-2.5-flash-lite
DEVVIT_SUBREDDIT=your_test_subreddit
```

Gemini or OpenAI keys enable the AI-first moderation loop. If provider access is unavailable, RedDefence fails closed: it logs/reviews items but does not warn, remove, or auto-reply.

For local playtest, `.env` is loaded through `dotenv`.

For deployed Reddit installs, set the key as a Devvit app setting:

```powershell
npx devvit settings set AI_PROVIDER
npx devvit settings set AI_MODEL
npx devvit settings set GROQ_API_KEY
```

Use:

```txt
AI_PROVIDER = gemini
AI_MODEL = gemini-2.5-flash-lite
GEMINI_API_KEY = your Gemini key
```

The Gemini key is configured as a secret global app setting in `devvit.json`, so the frontend never sees it.

If the Devvit settings CLI returns a settings RPC error, open the installed RedDefence post as a moderator, go to **Settings**, and save:

```txt
Provider: Gemini
Model: gemini-2.5-flash-lite
Gemini API key: your Gemini key
```

That in-app setup stores the key server-side in Devvit Redis for this subreddit install. The key is never returned to the browser and the UI only shows whether a key is present.

## 5. Run Locally / Playtest

Start Devvit playtest:

```bash
npx devvit playtest your_test_subreddit
```

Or set:

```bash
DEVVIT_SUBREDDIT=your_test_subreddit
npx devvit playtest
```

PowerShell:

```powershell
$env:DEVVIT_SUBREDDIT="your_test_subreddit"
npx devvit playtest
```

The Devvit CLI builds the app, installs it on the test subreddit, and streams logs.

## 6. Install on Test Subreddit

After upload:

```bash
npx devvit upload
npx devvit install your_test_subreddit
```

For a private upload, Reddit may require the test subreddit to be small enough for private app installs.

## 7. Open the App

After install, use the subreddit moderator menu:

```txt
Open RedDefence Command Center
```

This creates a RedDefence custom post. Open the post and click:

```txt
Open Defence Command Center
```

The command center is moderator-only. Non-moderators may see that the custom post exists, but the splash screen does not show the open button and every `/api/*` dashboard/action route returns `403` unless the current viewer is a moderator of that subreddit.

## 8. Real Friends/Test-Account Scenario

Use a small subreddit you moderate. Keep the initial mode as **Assist**.

Ask 5-6 friends or test accounts to create:

- normal comments that should stay safe
- one or two heated comments
- repeated/near-duplicate comments
- a repeated link
- rule questions such as "Which flair should I use?" or "Why was my post removed?"

Then open RedDefence and check:

- **Live Queue**
- **Duplicate Swarms**
- **Risky Users**
- **Threads**
- **Rule Questions**
- **Audit Log**

## 9. Test Live Comment Pipeline

Live triggers are configured in `devvit.json`:

```json
"triggers": {
  "onAppInstall": "/internal/triggers/on-app-install",
  "onCommentCreate": "/internal/triggers/on-comment-create",
  "onPostCreate": "/internal/triggers/on-post-create"
}
```

To test:

1. Install/playtest on a subreddit where you moderate.
2. Create a normal post or comment.
3. Create a risky test comment, for example:

```txt
You people are idiots, leave this sub.
```

4. Open RedDefence and check Live Queue, Audit Log, Risky Users, and Thread War Room.

Use a test subreddit and test accounts. Do not run harsh live tests in a real production community.

## 10. Enable / Disable Autopilot

Open **Policy Lab**.

Modes:

- **Observe**: analyze and log only.
- **Assist**: suggest actions and draft replies.
- **Warn**: automatically warn medium-risk users, respecting cooldown.
- **Autopilot**: auto-remove only high-confidence content above threshold.
- **Emergency Shield**: temporary strict mode with auto-expiry.

Default mode is **Assist**.

Recommended recording path:

1. Start in Assist.
2. Show Shadow Mode Preview.
3. Activate Emergency Shield.
4. Show Audit Log and rollback.

## 11. AI Provider Setup

The AI classifier and rule-question detector are server-side only. The frontend never sees API keys.

Gemini local env, recommended for Devvit-compatible free-tier-friendly live tests:

```env
AI_PROVIDER=gemini
GEMINI_API_KEY=your_google_ai_studio_key
AI_MODEL=gemini-2.5-flash-lite
```

OpenAI env:

```env
AI_PROVIDER=openai
OPENAI_API_KEY=sk-...
AI_MODEL=gpt-4.1-mini
```

If the AI provider returns invalid JSON, times out, or is missing, RedDefence fails closed:

- no auto-removal
- no auto-warning
- no auto-reply
- a review/audit entry explains that AI was unavailable
- duplicate/thread signals may still be stored for context, but they do not replace the LLM moderation decision

For Gemini live tests, the server calls:

```txt
https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent
```

with model:

```txt
gemini-2.5-flash-lite
```

## 12. Storage Model

RedDefence uses Devvit Redis. Keys are scoped by subreddit:

```txt
rd:<subredditId>:policy
rd:<subredditId>:decisions
rd:<subredditId>:users
rd:<subredditId>:clusters
rd:<subredditId>:threads
rd:<subredditId>:audit
rd:<subredditId>:rule_questions
rd:<subredditId>:timeline
rd:<subredditId>:briefings
```

The app stores excerpts, hashes, summaries, evidence, and action state. It does not store huge raw text forever.

## 13. Fresh Live-Data Reset

There is no visible "clear store data" button in the app UI. For a clean live demo run, use the subreddit moderator menu:

```txt
Start Fresh RedDefence Session
```

That clears RedDefence moderation data for the current subreddit, preserves policy and AI provider config, creates a fresh command center post, and opens it.

Moderators can also call the hidden reset route from the installed RedDefence webview browser console:

```js
fetch('/api/admin/reset-live-data', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: '{}'
}).then((r) => r.json()).then(console.log)
```

This clears decisions, risky users, threads, duplicate clusters, rule questions, audit log, timeline, daily stats, warning cooldowns, and emergency state for the current subreddit. It preserves policy and AI provider config so you do not need to paste the Gemini key again.

For the current live-demo build, the app also runs a one-time install/upgrade cleanup marker named `live-demo-reset-2026-05-28`. It clears the same data once for the installed subreddit, then records a Redis marker so future reloads do not keep wiping live test data.

## 14. Real Testing Notes

Real:

- Devvit Web app structure.
- Devvit Redis storage.
- Backend routes.
- Policy updates.
- AI-first risk scoring and strict fail-closed guardrails.
- Duplicate normalization/hash/similarity detection.
- User and thread risk updates.
- Audit logging.
- Rollback state.
- Triggers for posts/comments when installed.
- Server-side AI API call path.

When content IDs are real `t1_` comments or `t3_` posts and permissions are available, action code attempts Reddit remove/approve/reply APIs. Start in Assist Mode so you can confirm the queue before allowing stricter automation.

## 15. Deploy / Publish

Type-check and build:

```bash
npm run type-check
npm run build
```

Upload:

```bash
npx devvit upload
```

Install:

```bash
npx devvit install your_test_subreddit
```

Publish when ready:

```bash
npx devvit publish
```

## 16. Troubleshooting

### Devvit says the app name is taken

Rename `name` in:

```txt
devvit.json
package.json
```

Then upload again.

### Dashboard is empty

Create a fresh post or comment after installing/playtesting the app. If still empty, check playtest logs:

```bash
npx devvit logs your_test_subreddit
```

### AI does not work

Leave the key blank only to test fail-closed behavior, or set:

```env
AI_PROVIDER=gemini
GEMINI_API_KEY=your_google_ai_studio_key
```

Fail-closed mode is expected and safe for setup testing, but the hackathon demo should use Gemini or OpenAI for AI-first decisions.

### Remove/warn does not affect Reddit content

Real Reddit actions require real `t1_` or `t3_` content IDs and moderator permissions.

### Trigger data does not appear

Confirm the app is installed on the subreddit and the trigger config exists in `devvit.json`. Then create a new post/comment after installation.

### Build fails after editing

Run:

```bash
npm run type-check
npm run build
```

Fix TypeScript errors first. Devvit upload should be done only after a clean build.

## 17. Known Limitations

- No automatic permanent bans by design.
- Rule answers are general and should be customized per subreddit before production use.
- The AI classifier supports Gemini and OpenAI through Devvit app settings, the moderator-only in-app AI config screen, or local server-side environment variables. Groq is not recommended for deployed Devvit because Reddit currently blocks non-approved AI provider domains.
- For a fully clean production-style run, install the app on a fresh test subreddit and use new live comments.
- Live Reddit actions are attempted only when target IDs look like real Reddit thing IDs.
- False-positive learning stores feedback and rollback state, but does not yet retrain a model.
