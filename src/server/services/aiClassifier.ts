import type { AiDecision, NewContentInput, PolicyConfig } from '../../shared/types';
import { clamp } from '../storage/redisRepository';

const toxicityTerms = [
  'idiot',
  'moron',
  'stupid',
  'trash',
  'clown',
  'shut up',
  'go away',
  'loser',
  'worthless',
  'kill yourself',
  'threat',
  'dox',
  'scam',
  'spam',
  'hate',
];

const severeTerms = ['kill yourself', 'dox', 'i will find you', 'die', 'threat'];
const ruleQuestionTerms = [
  'why was my post removed',
  'what rule',
  'which flair',
  'can i post',
  'why did i get warned',
  'mods approve',
  'message the mods',
];

const parseJsonObject = (text: string) => {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('No JSON object in model response');
  }
};

export const validateAiDecision = (value: unknown): AiDecision | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const candidate = value as Partial<AiDecision>;
  if (
    typeof candidate.risk_score !== 'number' ||
    typeof candidate.confidence !== 'number' ||
    typeof candidate.category !== 'string' ||
    typeof candidate.recommended_action !== 'string' ||
    (!Array.isArray(candidate.evidence) && typeof candidate.evidence !== 'string')
  ) {
    return undefined;
  }

  const evidence = Array.isArray(candidate.evidence)
    ? candidate.evidence
    : [candidate.evidence];

  return {
    risk_score: clamp(candidate.risk_score),
    confidence: Math.max(0, Math.min(1, candidate.confidence)),
    category: candidate.category,
    matched_rule: candidate.matched_rule ?? 'Rule 2: Be Civil',
    recommended_action: candidate.recommended_action,
    evidence: evidence.map(String).slice(0, 5),
    safe_warning_reply:
      candidate.safe_warning_reply ??
      'Please keep the discussion civil. You are welcome to disagree, but avoid direct personal attacks.',
    needs_human_review: Boolean(candidate.needs_human_review),
  };
};

export const fallbackClassify = (
  input: NewContentInput,
  policy: PolicyConfig
): AiDecision => {
  const lower = input.text.toLowerCase();
  const toxicHits = toxicityTerms.filter((term) => lower.includes(term));
  const severeHits = severeTerms.filter((term) => lower.includes(term));
  const repeatedWords = lower.match(/\b(\w+)\b(?:\s+\1\b){2,}/g) ?? [];
  const suspiciousLinks = (lower.match(/https?:\/\//g) ?? []).length;
  const asksRuleQuestion = ruleQuestionTerms.some((term) => lower.includes(term));
  const allCapsRatio =
    input.text.length > 20
      ? (input.text.match(/[A-Z]/g)?.length ?? 0) / Math.max(1, input.text.replace(/\s/g, '').length)
      : 0;

  let score = 8;
  score += toxicHits.length * 18;
  score += severeHits.length * 32;
  score += repeatedWords.length * 9;
  score += suspiciousLinks >= 2 ? 16 : 0;
  score += allCapsRatio > 0.55 ? 9 : 0;
  score += policy.tone === 'strict' ? 5 : policy.tone === 'relaxed' ? -5 : 0;

  const category = severeHits.length
    ? 'threat_or_severe_abuse'
    : asksRuleQuestion
      ? 'rule_question'
      : suspiciousLinks >= 2
        ? 'spam_or_link_pattern'
        : toxicHits.length
          ? 'personal_attack'
          : 'low_risk';

  const evidence = [
    ...toxicHits.slice(0, 3).map((term) => `Matched risky phrase: "${term}"`),
    ...severeHits.slice(0, 2).map((term) => `Matched severe phrase: "${term}"`),
    ...(repeatedWords.length ? ['Repeated-word escalation pattern'] : []),
    ...(suspiciousLinks >= 2 ? ['Multiple links in one item'] : []),
    ...(asksRuleQuestion ? ['Looks like a moderation or rule question'] : []),
  ];

  return {
    risk_score: clamp(score),
    confidence: Math.min(0.91, 0.42 + evidence.length * 0.12),
    category,
    matched_rule:
      category === 'rule_question'
        ? 'Rule guidance request'
        : category === 'spam_or_link_pattern'
          ? 'Rule 4: No Spam or Duplicate Posts'
          : 'Rule 2: Be Civil',
    recommended_action:
      score >= policy.toxicityAutoRemoveThreshold
        ? 'remove_and_warn'
        : score >= policy.warningThreshold
          ? 'warn'
          : asksRuleQuestion
            ? 'answer_rule_question'
            : 'monitor',
    evidence: evidence.length ? evidence : ['No high-risk language found by fallback engine'],
    safe_warning_reply:
      'Please keep the discussion civil. Your recent comment was flagged because it may contain a personal attack. You are welcome to disagree strongly, but avoid insulting other users directly.',
    needs_human_review: score >= 40 && score < policy.toxicityAutoRemoveThreshold,
  };
};

export const classifyWithAi = async (
  input: NewContentInput,
  policy: PolicyConfig
): Promise<{ decision: AiDecision; provider: 'openai' | 'groq' | 'fallback'; error?: string }> => {
  const provider = process.env.AI_PROVIDER ?? 'groq';
  const openAiKey = process.env.OPENAI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;
  const model =
    process.env.AI_MODEL ||
    (provider === 'groq' ? 'llama-3.1-8b-instant' : 'gpt-4.1-mini');

  if (provider === 'groq') {
    if (!groqKey) {
      return { decision: fallbackClassify(input, policy), provider: 'fallback' };
    }

    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'You are a moderation risk classifier for subreddit moderators. Return only a JSON object with these exact keys: risk_score, confidence, category, matched_rule, recommended_action, evidence, safe_warning_reply, needs_human_review. evidence must be an array of short strings. recommended_action must be one of monitor, review, warn, remove, remove_and_warn, answer_rule_question. Do not recommend bans. Do not infer private identity or sensitive traits. Be conservative when context is unclear.',
            },
            {
              role: 'user',
              content: JSON.stringify({
                subreddit: input.subredditName,
                content_type: input.contentType,
                thread_title: input.threadTitle,
                text: input.text.slice(0, 2800),
                policy: {
                  mode: policy.mode,
                  tone: policy.tone,
                  warning_threshold: policy.warningThreshold,
                  remove_threshold: policy.toxicityAutoRemoveThreshold,
                },
                schema: {
                  risk_score: 'number 0-100',
                  confidence: 'number 0-1',
                  category: 'string',
                  matched_rule: 'string',
                  recommended_action: 'string',
                  evidence: 'array of concise strings',
                  safe_warning_reply: 'polite string',
                  needs_human_review: 'boolean',
                },
              }),
            },
          ],
        }),
      });

      if (!response.ok) {
        throw new Error(`Groq returned ${response.status}`);
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const outputText = data.choices?.[0]?.message?.content;
      if (!outputText) throw new Error('Groq returned no text');

      const decision = validateAiDecision(parseJsonObject(outputText));
      if (!decision) throw new Error('Groq returned invalid decision JSON');

      return { decision, provider: 'groq' };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Groq classification failed';
      return {
        decision: fallbackClassify(input, policy),
        provider: 'fallback',
        error: message,
      };
    }
  }

  if (!openAiKey || provider !== 'openai') {
    return { decision: fallbackClassify(input, policy), provider: 'fallback' };
  }

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${openAiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        input: [
          {
            role: 'system',
            content:
              'You are a moderation risk classifier for subreddit moderators. Return only JSON matching the requested schema. Do not infer private identity or sensitive traits. Be conservative when context is unclear.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              subreddit: input.subredditName,
              content_type: input.contentType,
              thread_title: input.threadTitle,
              text: input.text.slice(0, 2800),
              policy: {
                mode: policy.mode,
                tone: policy.tone,
                warning_threshold: policy.warningThreshold,
                remove_threshold: policy.toxicityAutoRemoveThreshold,
              },
              schema: {
                risk_score: 'number 0-100',
                confidence: 'number 0-1',
                category: 'string',
                matched_rule: 'string',
                recommended_action: 'string',
                evidence: 'array of concise strings',
                safe_warning_reply: 'polite string',
                needs_human_review: 'boolean',
              },
            }),
          },
        ],
        text: {
          format: {
            type: 'json_schema',
            name: 'reddefence_moderation_decision',
            strict: true,
            schema: {
              type: 'object',
              additionalProperties: false,
              properties: {
                risk_score: { type: 'number', minimum: 0, maximum: 100 },
                confidence: { type: 'number', minimum: 0, maximum: 1 },
                category: { type: 'string' },
                matched_rule: { type: 'string' },
                recommended_action: { type: 'string' },
                evidence: {
                  type: 'array',
                  items: { type: 'string' },
                  minItems: 1,
                  maxItems: 5,
                },
                safe_warning_reply: { type: 'string' },
                needs_human_review: { type: 'boolean' },
              },
              required: [
                'risk_score',
                'confidence',
                'category',
                'matched_rule',
                'recommended_action',
                'evidence',
                'safe_warning_reply',
                'needs_human_review',
              ],
            },
          },
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI returned ${response.status}`);
    }

    const data = (await response.json()) as {
      output_text?: string;
      output?: Array<{ content?: Array<{ text?: string }> }>;
    };
    const outputText =
      data.output_text ??
      data.output
        ?.flatMap((item) => item.content ?? [])
        .map((content) => content.text)
        .filter(Boolean)
        .join('\n');

    if (!outputText) throw new Error('Model returned no text');
    const decision = validateAiDecision(parseJsonObject(outputText));
    if (!decision) throw new Error('Model returned invalid decision JSON');

    return { decision, provider: 'openai' };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI classification failed';
    return {
      decision: fallbackClassify(input, policy),
      provider: 'fallback',
      error: message,
    };
  }
};
