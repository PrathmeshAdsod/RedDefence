import type { AiDecision, NewContentInput, PolicyConfig } from '../../shared/types';
import { clamp } from '../storage/redisRepository';
import { getAiConfig } from './aiConfig';

const toxicityTerms = [
  'idiot',
  'moron',
  'stupid',
  'trash',
  'clown',
  'pathetic',
  'criminal',
  'criminals',
  'crminal',
  'crminals',
  'donkey',
  'donkeys',
  'garbage',
  'corrupt',
  'scum',
  'fraud',
  'useless',
  'nonsense',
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
  'top rules',
  'community rules',
  'subreddit rules',
  'what are the rules',
  'what rules',
  'what are the top rules',
  'rules of community',
  'rules of this community',
  'community guidelines',
  'what rule',
  'which flair',
  'can i post',
  'why did i get warned',
  'mods approve',
  'message the mods',
];

const directAttackTerms = [
  'idiot',
  'moron',
  'stupid',
  'trash',
  'clown',
  'pathetic',
  'criminal',
  'criminals',
  'crminal',
  'crminals',
  'donkey',
  'donkeys',
  'garbage',
  'worthless',
  'corrupt',
  'scum',
  'fraud',
  'useless',
  'nonsense',
].join('|');

export const hasRuleQuestionIntent = (text: string) => {
  const lower = text.toLowerCase();
  return (
    ruleQuestionTerms.some((term) => lower.includes(term)) ||
    /why (was|is) my (post|comment|submission) (removed|filtered|deleted)/i.test(text) ||
    /what rule did i break/i.test(text) ||
    /(which|what) flair/i.test(text) ||
    /are (links|highlight links|streams) allowed/i.test(text) ||
    /can (i|we) post (a )?(link|highlight|question)/i.test(text) ||
    /can mods approve/i.test(text) ||
    /where (are|can i find).{0,40}rules/i.test(text) ||
    /what are (the )?(top |main |community |subreddit )?rules/i.test(text) ||
    /rules of (this )?(community|subreddit|sub)/i.test(text) ||
    /reddefence|automated mod|mod bot/i.test(text)
  );
};

export const hasAbuseIntent = (text: string) => {
  const lower = text.toLowerCase();
  const toxicHit = toxicityTerms.some((term) => lower.includes(term));
  const directAttack = new RegExp(
    `\\b(you|mods|moderators|this community|this subreddit|this sub|everyone here|people here)\\b.{0,90}\\b(${directAttackTerms})\\b|\\b(${directAttackTerms})\\b.{0,70}\\b(you|mods|moderators|community|subreddit|sub|people here)\\b`,
    'i'
  ).test(text);
  return toxicHit || directAttack || severeTerms.some((term) => lower.includes(term));
};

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
  const asksRuleQuestion = hasRuleQuestionIntent(input.text);
  const abuseIntent = hasAbuseIntent(input.text);
  const directAttack = new RegExp(
    `\\b(you|mods|moderators|this community|this subreddit|this sub|everyone here|people here)\\b.{0,90}\\b(${directAttackTerms})\\b|\\b(${directAttackTerms})\\b.{0,70}\\b(you|mods|moderators|community|subreddit|sub|people here)\\b`,
    'i'
  ).test(input.text);
  const allCapsRatio =
    input.text.length > 20
      ? (input.text.match(/[A-Z]/g)?.length ?? 0) / Math.max(1, input.text.replace(/\s/g, '').length)
      : 0;

  let score = 8;
  score += toxicHits.length * 16;
  score += severeHits.length * 32;
  score += directAttack ? 16 : 0;
  score += repeatedWords.length * 9;
  score += suspiciousLinks >= 2 ? 16 : 0;
  score += allCapsRatio > 0.55 ? 9 : 0;
  score += asksRuleQuestion && !abuseIntent ? -6 : 0;
  score += policy.tone === 'strict' ? 5 : policy.tone === 'relaxed' ? -5 : 0;

  const category = severeHits.length
    ? 'threat_or_severe_abuse'
    : abuseIntent
      ? 'personal_attack'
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
    ...(directAttack ? ['Direct insult or accusation aimed at a person/community'] : []),
    ...(repeatedWords.length ? ['Repeated-word escalation pattern'] : []),
    ...(suspiciousLinks >= 2 ? ['Multiple links in one item'] : []),
    ...(asksRuleQuestion && !abuseIntent ? ['Looks like a moderation or rule question'] : []),
  ];

  return {
    risk_score: clamp(score),
    confidence: Math.min(0.91, Math.max(0.62, 0.52 + evidence.length * 0.1)),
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
          : asksRuleQuestion && !abuseIntent
            ? 'answer_rule_question'
            : score >= 40
              ? 'review'
              : 'monitor',
    evidence: evidence.length ? evidence : ['No high-risk language found by fallback engine'],
    safe_warning_reply:
      'Please keep the discussion civil. Your recent comment was flagged because it may contain a personal attack. You are welcome to disagree strongly, but avoid insulting other users directly.',
    needs_human_review: score >= 40 && score < policy.toxicityAutoRemoveThreshold,
  };
};

const allowedActions = new Set([
  'monitor',
  'review',
  'warn',
  'remove',
  'remove_and_warn',
  'answer_rule_question',
]);

const confidenceFloor = (decision: AiDecision) => {
  if (decision.category === 'rule_question') return 0.82;
  if (decision.risk_score >= 90) return 0.9;
  if (decision.risk_score >= 75) return 0.84;
  if (decision.risk_score >= 60) return 0.78;
  if (decision.risk_score >= 40) return 0.68;
  if (decision.recommended_action === 'monitor') return 0.64;
  return 0.58;
};

const calibrateAiDecision = (
  input: NewContentInput,
  policy: PolicyConfig,
  decision: AiDecision
): AiDecision => {
  const deterministic = fallbackClassify(input, policy);
  const ruleIntent = hasRuleQuestionIntent(input.text);
  const abuseIntent = hasAbuseIntent(input.text);
  const modelSaysRule =
    decision.category === 'rule_question' ||
    decision.recommended_action === 'answer_rule_question';
  let next: AiDecision = {
    ...decision,
    recommended_action: allowedActions.has(decision.recommended_action)
      ? decision.recommended_action
      : deterministic.recommended_action,
  };

  if (modelSaysRule && (!ruleIntent || abuseIntent)) {
    next = {
      ...next,
      category: deterministic.category === 'rule_question' ? 'personal_attack' : deterministic.category,
      matched_rule: deterministic.matched_rule,
      recommended_action: deterministic.recommended_action,
      evidence: [
        'Rule-question guardrail rejected a likely false rule-question classification',
        ...next.evidence,
      ],
    };
  }

  if (deterministic.risk_score >= 40 && deterministic.risk_score > next.risk_score + 8) {
    next = {
      ...next,
      risk_score: deterministic.risk_score,
      confidence: Math.max(next.confidence, deterministic.confidence),
      category: deterministic.category === 'low_risk' ? next.category : deterministic.category,
      matched_rule:
        deterministic.category === 'low_risk' ? next.matched_rule : deterministic.matched_rule,
      recommended_action:
        deterministic.recommended_action === 'monitor'
          ? next.recommended_action
          : deterministic.recommended_action,
      evidence: [
        `Deterministic safety floor raised score from ${Math.round(decision.risk_score)} to ${deterministic.risk_score}`,
        ...deterministic.evidence,
        ...next.evidence,
      ],
    };
  }

  if (ruleIntent && !abuseIntent && deterministic.category === 'rule_question') {
    next = {
      ...next,
      risk_score: Math.min(next.risk_score, 35),
      category: 'rule_question',
      matched_rule: 'Community rules guidance',
      recommended_action: 'answer_rule_question',
      evidence: Array.from(
        new Set(['Explicit moderation/rule question detected', ...next.evidence])
      ),
    };
  }

  return {
    ...next,
    risk_score: clamp(next.risk_score),
    confidence: Math.max(confidenceFloor(next), Math.min(1, next.confidence)),
    evidence: Array.from(new Set(next.evidence.filter(Boolean))).slice(0, 6),
    needs_human_review:
      next.needs_human_review ||
      (next.risk_score >= 40 && next.recommended_action !== 'answer_rule_question'),
  };
};

export const classifyWithAi = async (
  input: NewContentInput,
  policy: PolicyConfig
): Promise<{ decision: AiDecision; provider: 'openai' | 'groq' | 'fallback'; error?: string }> => {
  const { provider, openAiKey, groqKey, model } = await getAiConfig();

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
                'You are a moderation risk classifier for subreddit moderators. Return only a JSON object with these exact keys: risk_score, confidence, category, matched_rule, recommended_action, evidence, safe_warning_reply, needs_human_review. evidence must be an array of short strings. recommended_action must be one of monitor, review, warn, remove, remove_and_warn, answer_rule_question. Calibration: direct insults, demeaning names, or accusations aimed at users/mods/community such as "pathetic", "criminals", "donkeys", "idiot", "garbage" should usually score 65-88 depending severity; threats/doxing/self-harm abuse should score 95-100; normal disagreement should be under 30. Classify as rule_question only when the user explicitly asks about rules, flair, links, removals, warnings, approvals, mods, or RedDefence. A complaint like "why this community is pathetic" is not a rule_question; it is toxicity/personal_attack. Do not recommend bans. Do not infer private identity or sensitive traits.',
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

      const calibrated = calibrateAiDecision(input, policy, decision);
      return { decision: calibrated, provider: 'groq' };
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
              'You are a moderation risk classifier for subreddit moderators. Return only JSON matching the requested schema. Calibration: direct insults, demeaning names, or accusations aimed at users/mods/community such as "pathetic", "criminals", "donkeys", "idiot", "garbage" should usually score 65-88 depending severity; threats/doxing/self-harm abuse should score 95-100; normal disagreement should be under 30. Classify as rule_question only when the user explicitly asks about rules, flair, links, removals, warnings, approvals, mods, or RedDefence. A complaint like "why this community is pathetic" is not a rule_question; it is toxicity/personal_attack. Do not infer private identity or sensitive traits.',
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

    return { decision: calibrateAiDecision(input, policy, decision), provider: 'openai' };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI classification failed';
    return {
      decision: fallbackClassify(input, policy),
      provider: 'fallback',
      error: message,
    };
  }
};
