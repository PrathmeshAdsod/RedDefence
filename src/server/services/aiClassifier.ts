import type { AiDecision, AiProvider, NewContentInput, PolicyConfig } from '../../shared/types';
import { clamp } from '../storage/redisRepository';
import { getAiConfig } from './aiConfig';

const GROQ_CHAT_COMPLETIONS_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GEMINI_GENERATE_CONTENT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// ─── SEVERE TERMS ────────────────────────────────────────────────────────────
// Only terms so extreme they have almost no benign meaning in any context.
// "pathetic", "stupid", "garbage" etc. are NOT here — they need person-targeting to count.
const severeTerms = [
  'kill yourself',
  'kys',
  'i will find you',
  'i know where you live',
  'dox your',
  'doxx your',
  'swat you',
];

// ─── PERSON-TARGETED ATTACK PATTERNS ─────────────────────────────────────────
// Must be directed AT a person (you, mods, this user, this person, op) — NOT at things.
// e.g. "you are pathetic" YES, "they are pathetic [about clothes]" NO.
const personTargetWords = [
  'you', 'your', 'u', 'ur',
  'mods', 'moderators', 'mod team', 'op', 'this user', 'this person',
  'everyone here', 'all of you', 'you people', 'people like you',
];

const insultAdjectives = [
  'idiot', 'moron', 'pathetic', 'stupid', 'dumb', 'worthless',
  'trash', 'garbage', 'clown', 'loser', 'corrupt', 'scum',
  'fraud', 'useless', 'criminal', 'donkey', 'imbecile', 'braindead',
  'brainless', 'spineless',
];

// Only "shut up", "go away" etc. when clearly directed at a person in conversation
const directHostilePhrases = [
  'shut up', 'go away', 'get out', 'get lost', 'drop dead',
];

// ─── RULE QUESTION TERMS ─────────────────────────────────────────────────────
const ruleQuestionTerms = [
  'why was my post removed', 'top rules', 'community rules', 'subreddit rules',
  'what are the rules', 'what rules', 'what are the top rules', 'rules of community',
  'rules of this community', 'community guidelines', 'what rule', 'which flair',
  'can i post', 'why did i get warned', 'mods approve', 'message the mods',
];

/**
 * Returns true ONLY for explicit severe threats/doxing — things with near-zero
 * benign interpretations regardless of context.
 */
const hasSevereThreats = (text: string): boolean => {
  const lower = text.toLowerCase();
  return severeTerms.some((term) => lower.includes(term));
};

/**
 * Returns true when an insult is CLEARLY directed at a person in the conversation,
 * not when it describes a thing, situation, or is used in casual social banter.
 *
 * Requires: [person-target] + [insult] within ~10 words, OR [insult] + [person-target].
 * Examples:
 *   "you are pathetic" → true
 *   "they are pathetic" (about clothes) → false (no person-target pronoun in context)
 *   "mods are idiots" → true
 *   "hahaha they are pathetic" → false (no person-target)
 */
const hasPersonDirectedAttack = (text: string): boolean => {
  const lower = text.toLowerCase();

  // Check for direct insult combinations with person-targeting words nearby
  for (const insult of insultAdjectives) {
    if (!lower.includes(insult)) continue;
    for (const target of personTargetWords) {
      // Allow up to 12 words between target and insult (bidirectional)
      const pattern = new RegExp(
        `\\b${target}\\b.{0,60}\\b${insult}\\b|\\b${insult}\\b.{0,60}\\b${target}\\b`,
        'i'
      );
      if (pattern.test(text)) return true;
    }
  }

  // Check direct hostile phrases ("shut up" etc.) with person-targeting nearby
  for (const phrase of directHostilePhrases) {
    if (!lower.includes(phrase)) continue;
    for (const target of personTargetWords) {
      const pattern = new RegExp(
        `\\b${target}\\b.{0,40}${phrase}|${phrase}.{0,40}\\b${target}\\b`,
        'i'
      );
      if (pattern.test(text)) return true;
    }
    // Also catch when it's a very short message (< 6 words) that IS the direct phrase
    const words = lower.split(/\s+/).filter(Boolean);
    if (words.length <= 6 && lower.includes(phrase)) return true;
  }

  return false;
};

/**
 * Combined abuse check. Returns true ONLY for:
 * - Severe threats/doxing (always), OR
 * - Clear person-directed insults
 *
 * Does NOT fire on: casual insults about things, playful banter, sports frustration,
 * "they are pathetic [about some object]", mild profanity without targeting.
 */
export const hasAbuseIntent = (text: string): boolean => {
  return hasSevereThreats(text) || hasPersonDirectedAttack(text);
};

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

const errorBody = async (response: Response) => {
  const text = await response.text().catch(() => '');
  if (!text) return '';
  return `: ${text.slice(0, 500)}`;
};

const parseGeminiText = (data: unknown) => {
  const response = data as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return response.candidates?.[0]?.content?.parts
    ?.map((part) => part.text)
    .filter(Boolean)
    .join('\n');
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
      'Please keep the discussion civil.',
    needs_human_review: Boolean(candidate.needs_human_review),
  };
};

const unavailableAiDecision = (error?: string): AiDecision => ({
  risk_score: 0,
  confidence: 0,
  category: 'ai_unavailable',
  matched_rule: 'AI analysis unavailable',
  recommended_action: 'review',
  evidence: [
    'AI provider did not return a valid decision — no automated action taken',
    'Content queued for human moderator review',
    ...(error ? [`Provider note: ${error}`] : []),
  ],
  safe_warning_reply: '',
  needs_human_review: true,
});

const allowedActions = new Set([
  'monitor', 'review', 'warn', 'remove', 'remove_and_warn', 'answer_rule_question',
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

/**
 * Calibrate the LLM decision with strict guardrails.
 *
 * The LLM is ALWAYS PRIMARY. Guardrails only:
 * 1. Block auto-answer if the comment has clear abuse intent alongside a rule question
 * 2. Confirm rule-question routing when intent is unambiguous
 * 3. NEVER upgrade a 'monitor' or 'review' to 'remove' — only the LLM can suggest remove
 * 4. Downgrade 'remove' to 'warn' if confidence < 0.88 or score < 85
 */
const calibrateAiDecision = (
  input: NewContentInput,
  policy: PolicyConfig,
  decision: AiDecision
): AiDecision => {
  const ruleIntent = hasRuleQuestionIntent(input.text);
  const abuseIntent = hasAbuseIntent(input.text);
  const modelSaysRule =
    decision.category === 'rule_question' ||
    decision.recommended_action === 'answer_rule_question';

  let next: AiDecision = {
    ...decision,
    recommended_action: allowedActions.has(decision.recommended_action)
      ? decision.recommended_action
      : 'review',
  };

  // GUARDRAIL 1: Block auto-answer if abuse is also present
  if (modelSaysRule && abuseIntent) {
    next = {
      ...next,
      recommended_action: 'review',
      risk_score: Math.max(next.risk_score, 45),
      needs_human_review: true,
      evidence: [
        'Auto-answer blocked: comment mixes rule question with abusive language',
        ...next.evidence,
      ],
    };
  }

  // GUARDRAIL 2: Confirm rule question routing when unambiguous
  if (ruleIntent && !abuseIntent && next.risk_score < policy.warningThreshold) {
    next = {
      ...next,
      risk_score: Math.min(next.risk_score, 35),
      category: 'rule_question',
      matched_rule: 'Community rules guidance',
      recommended_action: 'answer_rule_question',
      evidence: Array.from(
        new Set(['Confirmed explicit rule/moderation question', ...next.evidence])
      ),
    };
  }

  // GUARDRAIL 3: Safety brake on remove — only allow if LLM is highly confident
  // This prevents borderline content from being auto-removed.
  // "pathetic about clothes" should never reach remove even if LLM somehow suggests it.
  if (
    (next.recommended_action === 'remove' || next.recommended_action === 'remove_and_warn') &&
    (next.confidence < 0.88 || next.risk_score < 85)
  ) {
    next = {
      ...next,
      recommended_action: 'warn',
      evidence: [
        `Safety brake: remove downgraded to warn (confidence ${(next.confidence * 100).toFixed(0)}% < 88% or score ${next.risk_score} < 85)`,
        ...next.evidence,
      ],
      needs_human_review: true,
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

// Defence-focused system prompt
const buildModerationSystemPrompt = (contentType: 'post' | 'comment') => {
  const contentDesc = contentType === 'post'
    ? 'Reddit post (title + body)'
    : 'Reddit comment';
  return `You are RedDefence AI, an autonomous Reddit moderation assistant. Analyse the ${contentDesc} below and return ONLY a JSON object.

CRITICAL PRINCIPLE: You are LLM-FIRST. Use context, tone, and intent. Do NOT flag casual banter, sarcasm, jokes, or social comments as harmful. People say "pathetic", "trash", "garbage" casually in sports discussions, fashion critiques, gaming — this is normal human expression. Your job is to catch REAL harm, not sanitize casual conversation.

Return JSON with these exact keys:
- risk_score: number 0-100 (0=safe, 100=severe violation)
- confidence: number 0.0-1.0 (your certainty)
- category: one of: personal_attack, harassment, hate_speech, spam, duplicate_swarm, rule_question, low_risk, off_topic, misinformation, threat, self_harm_risk, civility_violation
- matched_rule: the specific rule violated (or "No rule violation" if safe)
- recommended_action: one of: monitor, review, warn, remove, remove_and_warn, answer_rule_question
- evidence: array of 2-4 concise strings explaining your reasoning (quote the exact text)
- safe_warning_reply: A short, warm, personalized reply if a warning is appropriate. Empty string "" if no warning needed.
- needs_human_review: boolean

SCORING CALIBRATION (read carefully):
- 0-20: Safe content. Normal conversation, jokes, sarcasm, casual words like "pathetic/trash/garbage/terrible" used about things NOT people. → monitor or no action
- 20-40: Very low risk. Mild frustration, strong opinions, hyperbole. → monitor
- 40-60: Borderline. Slightly heated but not clearly abusive. → review (human decides)
- 60-75: Clear civility issue. Insults directed at a specific person in this thread. → warn
- 75-88: Serious violation. Clear targeted harassment or repeated personal attacks. → warn (or review for remove)
- 88-95: Severe. Explicit hate speech, sustained targeted harassment, graphic threats. → remove with high confidence
- 95-100: Extreme. Credible threats, doxing, calls for violence, self-harm encouragement. → remove immediately

EXAMPLES OF WHAT IS NOT A VIOLATION (score 0-30):
- "hahaha they are pathetic" about someone's new clothes → 5, low_risk, monitor
- "this team is absolute garbage" → 8, low_risk, monitor
- "lol what a disaster" → 3, low_risk, monitor
- "honestly this is so stupid" about a game result → 10, low_risk, monitor
- "i hate mondays" → 0, low_risk, monitor

EXAMPLES OF WHAT IS A VIOLATION (score 60+):
- "you are such an idiot, I can't believe you posted this" → 72, personal_attack, warn
- "mods are corrupt morons" → 68, civility_violation, warn
- "I will find out where you live" → 98, threat, remove
- "kill yourself loser" → 99, harassment, remove

REMOVAL RULE: Only recommend 'remove' for content scoring 88+ with confidence 0.88+. Everything else should be warn, review, or monitor. When in doubt, choose the LESS severe action.`;
};

const classifierPayload = (input: NewContentInput, policy: PolicyConfig) => ({
  subreddit: input.subredditName,
  content_type: input.contentType,
  thread_title: input.threadTitle,
  author: input.author,
  text: input.text.slice(0, 3000),
  policy: {
    mode: policy.mode,
    tone: policy.tone,
    warning_threshold: policy.warningThreshold,
    remove_threshold: policy.toxicityAutoRemoveThreshold,
  },
});

const classifyWithGroq = async (
  input: NewContentInput,
  policy: PolicyConfig,
  key: string,
  model: string
) => {
  const response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_completion_tokens: 900,
      top_p: 1,
      stream: false,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: buildModerationSystemPrompt(input.contentType) },
        { role: 'user', content: JSON.stringify(classifierPayload(input, policy)) },
      ],
    }),
  });

  if (!response.ok) throw new Error(`Groq returned ${response.status}${await errorBody(response)}`);
  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const outputText = data.choices?.[0]?.message?.content;
  if (!outputText) throw new Error('Groq returned no text');
  const decision = validateAiDecision(parseJsonObject(outputText));
  if (!decision) throw new Error('Groq returned invalid decision JSON');
  return decision;
};

const classifyWithGemini = async (
  input: NewContentInput,
  policy: PolicyConfig,
  key: string,
  model: string
) => {
  const response = await fetch(
    `${GEMINI_GENERATE_CONTENT_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `${buildModerationSystemPrompt(input.contentType)}\n\nReturn only a valid JSON object.\n\nInput:\n${JSON.stringify(classifierPayload(input, policy))}`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 900,
          responseMimeType: 'application/json',
        },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini returned ${response.status}${await errorBody(response)}`);
  }
  const outputText = parseGeminiText(await response.json());
  if (!outputText) throw new Error('Gemini returned no text');
  const decision = validateAiDecision(parseJsonObject(outputText));
  if (!decision) throw new Error('Gemini returned invalid decision JSON');
  return decision;
};

const classifyWithOpenAi = async (
  input: NewContentInput,
  policy: PolicyConfig,
  key: string,
  model: string
) => {
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      input: [
        { role: 'system', content: buildModerationSystemPrompt(input.contentType) },
        { role: 'user', content: JSON.stringify(classifierPayload(input, policy)) },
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
              evidence: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 5 },
              safe_warning_reply: { type: 'string' },
              needs_human_review: { type: 'boolean' },
            },
            required: [
              'risk_score', 'confidence', 'category', 'matched_rule',
              'recommended_action', 'evidence', 'safe_warning_reply', 'needs_human_review',
            ],
          },
        },
      },
    }),
  });

  if (!response.ok) throw new Error(`OpenAI returned ${response.status}${await errorBody(response)}`);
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

  if (!outputText) throw new Error('OpenAI returned no text');
  const decision = validateAiDecision(parseJsonObject(outputText));
  if (!decision) throw new Error('OpenAI returned invalid decision JSON');
  return decision;
};

export const classifyWithAi = async (
  input: NewContentInput,
  policy: PolicyConfig
): Promise<{ decision: AiDecision; provider: AiProvider; error?: string }> => {
  const { provider, openAiKey, groqKey, geminiKey, model } = await getAiConfig();
  const modelFor = (candidate: 'gemini' | 'groq' | 'openai') =>
    candidate === provider
      ? model
      : candidate === 'gemini'
        ? 'gemini-2.5-flash-lite'
        : candidate === 'groq'
          ? 'llama-3.1-8b-instant'
          : 'gpt-4.1-mini';
  const attempts: Array<{ provider: 'gemini' | 'groq' | 'openai'; key: string; model: string }> = [];

  if (provider === 'gemini' && geminiKey) {
    attempts.push({ provider: 'gemini', key: geminiKey, model: modelFor('gemini') });
  }
  if (provider === 'groq' && groqKey) {
    attempts.push({ provider: 'groq', key: groqKey, model: modelFor('groq') });
  }
  if (provider === 'openai' && openAiKey) {
    attempts.push({ provider: 'openai', key: openAiKey, model: modelFor('openai') });
  }
  if (provider !== 'gemini' && geminiKey) {
    attempts.push({ provider: 'gemini', key: geminiKey, model: modelFor('gemini') });
  }
  if (provider !== 'openai' && openAiKey) {
    attempts.push({ provider: 'openai', key: openAiKey, model: modelFor('openai') });
  }

  const errors: string[] = [];
  for (const attempt of attempts) {
    try {
      const rawDecision =
        attempt.provider === 'gemini'
          ? await classifyWithGemini(input, policy, attempt.key, attempt.model)
          : attempt.provider === 'groq'
            ? await classifyWithGroq(input, policy, attempt.key, attempt.model)
            : await classifyWithOpenAi(input, policy, attempt.key, attempt.model);
      return {
        decision: calibrateAiDecision(input, policy, rawDecision),
        provider: attempt.provider,
        error: errors.length ? errors.join('; ') : undefined,
      };
    } catch (error) {
      errors.push(
        `${attempt.provider}: ${error instanceof Error ? error.message : 'classification failed'}`
      );
    }
  }

  // When AI is unavailable: NO automated action, only queue for human review
  return {
    decision: unavailableAiDecision(errors.join('; ') || 'AI provider key not configured'),
    provider: 'ai_unavailable',
    error: errors.length ? errors.join('; ') : 'AI provider key not configured',
  };
};
