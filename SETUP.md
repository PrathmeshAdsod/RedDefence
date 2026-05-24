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
      "domains": ["api.openai.com", "api.groq.com", "generativelanguage.googleapis.com"]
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
AI_PROVIDER=groq
OPENAI_API_KEY=
GROQ_API_KEY=
GEMINI_API_KEY=
AI_MODEL=llama-3.1-8b-instant
DEVVIT_SUBREDDIT=your_test_subreddit
```

AI key is optional for live testing. If the configured provider key is blank, RedDefence uses the deterministic fallback scoring engine and does not crash.

For local playtest, `.env` is loaded through `dotenv`.

For deployed Reddit installs, set the key as a Devvit app setting:

```powershell
npx devvit settings set AI_PROVIDER
npx devvit settings set AI_MODEL
npx devvit settings set GROQ_API_KEY
```

Use:

```txt
AI_PROVIDER = groq
AI_MODEL = llama-3.1-8b-instant
GROQ_API_KEY = your Groq key
```

The Groq key is configured as a secret global app setting in `devvit.json`, so the frontend never sees it.

If the Devvit settings CLI returns a settings RPC error, open the installed RedDefence post as a moderator, go to **Settings**, and save:

```txt
Provider: Groq
Model: llama-3.1-8b-instant
Groq API key: your Groq key
```

That fallback stores the key server-side in Devvit Redis for this subreddit install. The key is never returned to the browser and the UI only shows whether a key is present.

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

Groq local env, recommended for free-tier-friendly live tests:

```env
AI_PROVIDER=groq
GROQ_API_KEY=gsk-...
AI_MODEL=llama-3.1-8b-instant
```

OpenAI env:

```env
AI_PROVIDER=openai
OPENAI_API_KEY=sk-...
AI_MODEL=gpt-4.1-mini
```

If the AI provider returns invalid JSON, times out, or is missing, RedDefence falls back to deterministic scoring:

- risky keywords
- severe phrases
- repeated words
- suspicious links
- duplicate hashes
- policy thresholds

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

## 13. Real Testing Notes

Real:

- Devvit Web app structure.
- Devvit Redis storage.
- Backend routes.
- Policy updates.
- Risk scoring and fallback engine.
- Duplicate normalization/hash/similarity detection.
- User and thread risk updates.
- Audit logging.
- Rollback state.
- Triggers for posts/comments when installed.
- Server-side AI API call path.

When content IDs are real `t1_` comments or `t3_` posts and permissions are available, action code attempts Reddit remove/approve/reply APIs. Start in Assist Mode so you can confirm the queue before allowing stricter automation.

## 14. Deploy / Publish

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

## 15. Troubleshooting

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

Leave the key blank for fallback mode or set:

```env
AI_PROVIDER=groq
GROQ_API_KEY=gsk-...
```

Fallback mode is expected and safe.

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

## 16. Known Limitations

- No automatic permanent bans by design.
- Rule answers are general and should be customized per subreddit before production use.
- The AI classifier supports Groq and OpenAI through Devvit app settings, the moderator-only in-app AI config screen, or local server-side environment variables.
- For a fully clean production-style run, install the app on a fresh test subreddit and use new live comments.
- Live Reddit actions are attempted only when target IDs look like real Reddit thing IDs.
- False-positive learning stores feedback and rollback state, but does not yet retrain a model.
