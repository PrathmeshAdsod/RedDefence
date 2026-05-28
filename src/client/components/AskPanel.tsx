import { useState } from 'react';
import { Bot, Send } from 'lucide-react';
import type { AskRedDefenceResponse } from '../../shared/types';
import { api } from '../lib/api';
import { Badge, Button, Panel } from './ui';

export const AskPanel = () => {
  const [question, setQuestion] = useState('Why is threat level high?');
  const [answer, setAnswer] = useState<AskRedDefenceResponse | null>(null);
  const [busy, setBusy] = useState(false);

  const ask = async () => {
    setBusy(true);
    try {
      setAnswer(await api.ask(question));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Ask RedDefence" eyebrow="Context assistant">
      <div className="flex gap-2">
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          className="rd-focus min-h-10 flex-1 rounded-md border border-white/10 bg-black/30 px-3 text-sm text-zinc-100 outline-none transition focus:border-sky-300/60"
        />
        <Button onClick={ask} disabled={busy} tone="ai" title="Ask RedDefence">
          <Send className="h-4 w-4" />
        </Button>
      </div>
      <div className="mt-4 rounded-lg border border-sky-300/20 bg-sky-400/[0.055] p-4">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-sky-100">
          <Bot className="h-4 w-4" />
          RedDefence answer
        </div>
        <p className="text-sm leading-6 text-zinc-300">
          {answer?.answer ?? 'Ask what happened, which users ignored warnings, or what to do next.'}
        </p>
        {answer?.citedSignals?.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {answer.citedSignals.slice(0, 4).map((signal) => (
              <Badge key={signal} tone="neutral">
                {signal}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>
    </Panel>
  );
};
