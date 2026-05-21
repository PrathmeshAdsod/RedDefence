import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Shield, Sparkles } from 'lucide-react';

export const Splash = () => {
  return (
    <div className="relative flex min-h-screen flex-col justify-center overflow-hidden bg-[#080b12] px-6 text-slate-100">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(225,29,72,0.18),transparent_34%),radial-gradient(circle_at_80%_10%,rgba(56,189,248,0.16),transparent_32%)]" />
      <div className="relative mx-auto flex max-w-xl flex-col items-center text-center">
        <div className="mb-5 grid h-16 w-16 place-items-center rounded-lg border border-red-400/30 bg-red-500/15">
          <Shield className="h-8 w-8 text-red-100" />
        </div>
        <div className="mb-3 inline-flex items-center gap-2 rounded-md border border-violet-400/20 bg-violet-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-violet-100">
          <Sparkles className="h-3.5 w-3.5" />
          Moderator command center
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">RedDefence AI</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">
          Defend your subreddit before chaos spreads. Signed in as {context.username ?? 'moderator'}.
        </p>
        <button
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-md border border-red-300/40 bg-red-500/20 px-5 text-sm font-semibold text-red-50 transition hover:-translate-y-0.5 hover:bg-red-500/30"
          onClick={(event) => requestExpandedMode(event.nativeEvent, 'app')}
        >
          Open Defence Command Center
        </button>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
