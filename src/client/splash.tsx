import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LockKeyhole, Shield, Sparkles } from 'lucide-react';
import type { ModeratorAccess } from '../shared/types';

export const Splash = () => {
  const [access, setAccess] = useState<ModeratorAccess | undefined>();

  useEffect(() => {
    let active = true;
    fetch('/api/access')
      .then((response) => response.json() as Promise<ModeratorAccess>)
      .then((next) => {
        if (active) setAccess(next);
      })
      .catch(() => {
        if (active) {
          setAccess({
            isModerator: false,
            username: context.username,
            subredditName: context.subredditName,
            reason: 'moderator_check_failed',
          });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const loading = !access;
  const allowed = access?.isModerator === true;

  return (
    <div className="relative flex min-h-screen flex-col justify-center overflow-hidden bg-[#050812] px-6 text-slate-100">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(14,165,233,0.2),transparent_34%),radial-gradient(circle_at_80%_10%,rgba(99,102,241,0.18),transparent_32%),radial-gradient(circle_at_50%_100%,rgba(20,184,166,0.1),transparent_36%)]" />
      <div className="relative mx-auto flex max-w-xl flex-col items-center text-center">
        <div className="mb-5 grid h-16 w-16 place-items-center rounded-lg border border-sky-300/35 bg-sky-400/10 shadow-[0_0_48px_rgba(14,165,233,0.22)]">
          <Shield className="h-8 w-8 text-sky-100" />
        </div>
        <div className="mb-3 inline-flex items-center gap-2 rounded-md border border-violet-400/20 bg-violet-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-violet-100">
          <Sparkles className="h-3.5 w-3.5" />
          Moderator command center
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">RedDefence AI</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">
          Defend your subreddit before chaos spreads. Signed in as {context.username ?? 'moderator'}.
        </p>
        {allowed ? (
          <button
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-md border border-sky-300/40 bg-sky-500/20 px-5 text-sm font-semibold text-sky-50 shadow-[0_12px_42px_rgba(14,165,233,0.16)] transition hover:-translate-y-0.5 hover:bg-sky-500/30"
            onClick={(event) => requestExpandedMode(event.nativeEvent, 'app')}
          >
            Open Defence Command Center
          </button>
        ) : (
          <div className="mt-6 inline-flex max-w-sm items-center gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-left text-sm text-slate-300">
            <LockKeyhole className="h-5 w-5 text-sky-200" />
            <span>
              {loading
                ? 'Checking moderator access...'
                : `Moderator-only tool for r/${access?.subredditName ?? context.subredditName}.`}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
