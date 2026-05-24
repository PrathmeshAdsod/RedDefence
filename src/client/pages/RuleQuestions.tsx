import { MessageCircleQuestion, Send } from 'lucide-react';
import type { RuleQuestion } from '../../shared/types';
import { Badge, Button, EmptyState, Panel } from '../components/ui';
import { percent, timeAgo, titleCase } from '../lib/format';

export const RuleQuestions = ({
  questions,
  onApprove,
}: {
  questions: RuleQuestion[];
  onApprove: (question: RuleQuestion) => void;
}) => (
  <Panel title="Rule Question Auto-Responder" eyebrow="Answer repeat moderator questions">
    <div className="space-y-3">
      {questions.length ? (
        questions.map((question) => (
          <div key={question.id} className="rounded-lg border border-white/10 bg-white/[0.045] p-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <MessageCircleQuestion className="h-4 w-4 text-sky-300" />
                  <h3 className="font-semibold text-slate-50">u/{question.author}</h3>
                  <Badge tone={question.status === 'answered' ? 'good' : question.status === 'drafted' ? 'ai' : 'neutral'}>
                    {titleCase(question.status)}
                  </Badge>
                  <Badge tone="neutral">{percent(question.confidence)} confidence</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {timeAgo(question.createdAt)} - {titleCase(question.questionType)}
                </p>
              </div>
              <Button
                onClick={() => onApprove(question)}
                disabled={question.status === 'answered'}
                title="Send or approve answer"
              >
                <Send className="h-4 w-4" />
                Approve
              </Button>
            </div>
            <blockquote className="mt-3 rounded-md border-l-2 border-sky-300/50 bg-black/20 px-4 py-3 text-sm text-slate-300">
              "{question.excerpt}"
            </blockquote>
            <div className="mt-3 whitespace-pre-line rounded-md border border-violet-400/20 bg-violet-500/10 p-3 text-sm leading-6 text-slate-300">
              {question.answer}
            </div>
          </div>
        ))
      ) : (
        <EmptyState title="No rule questions yet" body="Detected appeal, flair, link, and warning questions will appear here." />
      )}
    </div>
  </Panel>
);

