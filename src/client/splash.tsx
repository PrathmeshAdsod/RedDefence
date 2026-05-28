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
    <div className="rd-app relative flex min-h-screen flex-col justify-center overflow-hidden px-6">
      <div className="rd-backdrop pointer-events-none absolute inset-0" />
      <div className="rd-grid pointer-events-none absolute inset-0 opacity-70" />
      <div className="rd-scanline pointer-events-none absolute left-0 right-0 top-0" />
      <div className="relative mx-auto flex max-w-xl flex-col items-center text-center">
        <div className="rd-icon-tile mb-5 grid h-16 w-16 place-items-center rounded-lg border">
          <Shield className="h-8 w-8 text-sky-100" />
        </div>
        <div className="mb-3 inline-flex items-center gap-2 rounded-md border border-sky-300/25 bg-sky-400/[0.07] px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-sky-100">
          <Sparkles className="h-3.5 w-3.5" />
          Moderator command center
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">RedDefence AI</h1>
        <p className="mt-3 text-sm leading-6 text-zinc-400">
          Defend your subreddit before chaos spreads. Signed in as {context.username ?? 'moderator'}.
        </p>
        {allowed ? (
          <button
            className="rd-focus mt-6 inline-flex min-h-11 items-center justify-center rounded-md border border-sky-300/70 bg-sky-300 px-5 text-sm font-semibold text-black transition hover:-translate-y-0.5 hover:bg-sky-200"
            onClick={(event) => requestExpandedMode(event.nativeEvent, 'app')}
          >
            Open Defence Command Center
          </button>
        ) : (
          <div className="rd-soft-panel mt-6 inline-flex max-w-sm items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm text-zinc-300">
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
