import { reddit } from '@devvit/web/server';
import type { ContentDecision, NewContentInput, RuleQuestion } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import {
  getHashEntity,
  listHashEntities,
  makeId,
  nowIso,
  saveHashEntity,
} from '../storage/redisRepository';
import { addTimelineEvent, writeAuditLog } from './auditLogService';
import { hasAbuseIntent, hasRuleQuestionIntent } from './aiClassifier';
import { getAiConfig } from './aiConfig';
import { generateJsonWithAi } from './llmService';
import { getPolicy } from './policyService';

const patterns = [
  {
    type: 'rules_summary',
    match:
      /what (are|r) (the )?(top |main |basic |important |community |subreddit |sub )?rules|top rules of (the )?(community|subreddit|sub)|rules of (this )?(community|subreddit|sub)|where (are|can i find) (the )?(community |subreddit |sub )?rules|can someone (explain|share|send).{0,40}rules/i,
  },
  { type: 'removed_post', match: /why (was|is) my (post|comment) removed/i },
  { type: 'flair_help', match: /which flair|what flair|flair should/i },
  { type: 'link_rules', match: /can i post (a )?link|are links allowed/i },
  { type: 'warning_help', match: /why did i get warned|what rule did i break/i },
  { type: 'approval_help', match: /mods approve|can mods approve|approve my post/i },
  {
    type: 'reddefence_help',
    match:
      /what is reddefence|why did reddefence|reddefence ai|why did the bot|why did this bot|automated mod|mod bot/i,
  },
];

export const detectRuleQuestion = (text: string, decision?: ContentDecision) => {
  const found = patterns.find((pattern) => pattern.match.test(text));
  if (!found) {
    const aiSaysRuleQuestion =
      (decision?.category === 'rule_question' ||
        decision?.recommendedAction === 'answer_rule_question') &&
      hasRuleQuestionIntent(text);
    if (!aiSaysRuleQuestion) return undefined;

    return {
      questionType: inferRuleQuestionType(text),
      confidence: Math.max(0.75, Math.min(0.94, decision.confidence)),
    };
  }
  const confidence =
    found.type === 'rules_summary' ||
    found.type === 'removed_post' ||
    found.type === 'warning_help'
      ? 0.94
      : 0.82;
  return { questionType: found.type, confidence };
};

const inferRuleQuestionType = (text: string) => {
  const lower = text.toLowerCase();
  if (lower.includes('reddefence') || lower.includes('bot')) return 'reddefence_help';
  if (lower.includes('flair')) return 'flair_help';
  if (lower.includes('link')) return 'link_rules';
  if (lower.includes('removed') || lower.includes('remove')) return 'removed_post';
  if (lower.includes('warned') || lower.includes('warning')) return 'warning_help';
  if (lower.includes('approve')) return 'approval_help';
  if (lower.includes('rule')) return 'rules_summary';
  return 'general_rule_help';
};

type AiRuleDetection = {
  is_rule_question: boolean;
  question_type: string;
  confidence: number;
  evidence: string[];
};

type DetectedRuleQuestion = {
  questionType: string;
  confidence: number;
  evidence?: string[];
};

const detectionEvidence = (detected: DetectedRuleQuestion) => {
  return detected.evidence ?? [];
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

const detectRuleQuestionWithAi = async (
  input: NewContentInput
): Promise<{ questionType: string; confidence: number; evidence: string[] } | undefined> => {
  const { provider, groqKey, model } = await getAiConfig();
  if (provider !== 'groq' || !groqKey) return undefined;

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
              'Classify whether a Reddit comment is asking moderators about community rules, flair, links, removals, warnings, approvals, moderation bots, or RedDefence AI. Return only JSON with keys: is_rule_question, question_type, confidence, evidence. question_type must be one of rules_summary, flair_help, link_rules, removed_post, warning_help, approval_help, reddefence_help, general_rule_help, not_rule_question. A toxic complaint like "why this community is pathetic" is not a rule question unless it asks about rules/mod actions; classify it as not_rule_question.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              subreddit: input.subredditName,
              thread_title: input.threadTitle,
              text: input.text.slice(0, 1200),
            }),
          },
        ],
      }),
    });

    if (!response.ok) return undefined;
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return undefined;

    const parsed = parseJsonObject(content) as Partial<AiRuleDetection>;
    if (!parsed.is_rule_question || !parsed.question_type) return undefined;
    if (hasAbuseIntent(input.text) && !hasRuleQuestionIntent(input.text)) return undefined;
    return {
      questionType: parsed.question_type,
      confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0.76)),
      evidence: Array.isArray(parsed.evidence) ? parsed.evidence.map(String).slice(0, 3) : [],
    };
  } catch (error) {
    console.warn('RedDefence AI rule-question detection failed:', error);
    return undefined;
  }
};

const realThingId = (contentId?: string) => {
  return Boolean(contentId && /^t[13]_[a-z0-9]+$/i.test(contentId));
};

const asThingId = (contentId: string) => {
  return contentId as `t1_${string}` | `t3_${string}`;
};

type CommunityRule = {
  shortName: string;
  description?: string;
};

type AiRuleAnswer = {
  answer?: string;
};

const getCommunityRules = async (subredditName: string): Promise<CommunityRule[]> => {
  try {
    const rules = await reddit.getRules(subredditName);
    return rules
      .sort((left, right) => left.priority - right.priority)
      .slice(0, 5)
      .map((rule) => ({
        shortName: rule.shortName,
        description: rule.description?.trim(),
      }));
  } catch (error) {
    console.warn('RedDefence could not fetch subreddit rules:', error);
  }

  return [];
};

const fallbackRuleAnswer = (questionType: string, rules: CommunityRule[]) => {
  if (questionType === 'rules_summary') {
    if (rules.length > 0) {
      const topRules = rules.map((rule, index) => {
        const description = rule.description?.trim();
        return `${index + 1}. ${rule.shortName}${description ? ` - ${description}` : ''}`;
      });
      return `Hi! The top community rules are:\n\n${topRules.join('\n')}\n\nPlease check the subreddit rules/sidebar for the full wording before posting.`;
    }
    return 'Hi! Please check the subreddit rules/sidebar before posting. In general, keep discussion civil, avoid spam or repeated comments, use the correct flair, and message the moderators if you are unsure about a removal or rule interpretation.';
  }
  if (questionType === 'flair_help') {
    return 'Hi! This looks like a flair question. Please choose the flair that best describes the post topic. If none fit, pick the closest match and add context in the title or body so moderators can review it quickly.';
  }
  if (questionType === 'link_rules') {
    return 'Hi! Links may be allowed when they add context and follow the community rules. Avoid reposting the same link, add a short explanation, and check whether the topic was already posted recently.';
  }
  if (questionType === 'warning_help') {
    return 'Hi! Your item may have been flagged under the civility or spam rules. You can disagree or appeal, but keep replies focused on the rule and avoid personal attacks. If you think this was a mistake, message the moderators with a short explanation.';
  }
  if (questionType === 'approval_help') {
    return 'Hi! Moderators can review posts that were filtered or removed, but approval is not guaranteed. Please include context, use the right flair, and avoid reposting while you wait.';
  }
  if (questionType === 'reddefence_help') {
    return 'Hi! RedDefence AI is a moderator tool that helps prioritize risky comments, duplicate swarms, and rule questions. It does not issue permanent bans, and moderation actions are logged with evidence so moderators can review or roll them back.';
  }
  return 'Hi! Your post appears related to a community rule or moderation action. Please review the subreddit rules, add context if you repost, and message the moderators if you think a decision was a mistake.';
};

export const buildRuleAnswer = async (
  questionType: string,
  subredditName: string,
  originalQuestion?: string
) => {
  const rules = await getCommunityRules(subredditName);
  const fallback = fallbackRuleAnswer(questionType, rules);
  const ai = await generateJsonWithAi<AiRuleAnswer>({
    system:
      'You write safe, concise Reddit moderator replies. Return JSON with one key: answer. Answer only the user question using the supplied subreddit rules and product facts. Do not promise approval. Do not argue. Do not mention hidden scoring. Keep the reply under 140 words.',
    user: {
      subredditName,
      questionType,
      userQuestion: originalQuestion,
      subredditRules: rules,
      productFacts: [
        'RedDefence AI helps moderators prioritize risky comments, duplicate swarms, and rule questions.',
        'RedDefence AI does not issue permanent bans.',
        'Moderation actions are logged with evidence and can be reviewed or rolled back by moderators.',
      ],
      fallback,
    },
    maxTokens: 420,
  });

  const answer =
    ai.value && typeof ai.value.answer === 'string' && ai.value.answer.trim()
      ? ai.value.answer.trim()
      : fallback;
  return answer.slice(0, 1400);
};

export const maybeCreateRuleQuestion = async (
  input: NewContentInput,
  decision?: ContentDecision
) => {
  const deterministic = detectRuleQuestion(input.text, decision);
  const aiDetected =
    deterministic || hasAbuseIntent(input.text) ? undefined : await detectRuleQuestionWithAi(input);
  const detected: DetectedRuleQuestion | undefined = deterministic ?? aiDetected;
  if (!detected) return undefined;

  const policy = await getPolicy();
  const isAbusive = hasAbuseIntent(input.text);
  const shouldAutoAnswer =
    policy.mode !== 'observe' &&
    !isAbusive &&
    (decision?.riskScore ?? 0) < policy.warningThreshold &&
    detected.confidence * 100 >= policy.ruleQuestionAutoReplyThreshold;
  const status: RuleQuestion['status'] =
    shouldAutoAnswer
      ? 'answered'
      : detected.confidence >= 0.7
        ? 'drafted'
        : 'ignored';

  const { subredditId, subredditName } = getScope();
  const question: RuleQuestion = {
    id: makeId('question'),
    contentId: input.contentId,
    author: input.author,
    questionType: detected.questionType,
    excerpt: input.text.slice(0, 220),
    answer: await buildRuleAnswer(
      detected.questionType,
      input.subredditName ?? subredditName,
      input.text
    ),
    confidence: detected.confidence,
    status,
    createdAt: nowIso(),
    source: input.source ?? decision?.source ?? 'live',
  };

  await saveHashEntity(
    keys.questions(subredditId),
    keys.questionsIndex(subredditId),
    question.id,
    question,
    Date.parse(question.createdAt)
  );

  if (!shouldAutoAnswer) {
    await writeAuditLog({
      actionType: status === 'drafted' ? 'rule_question_answer_drafted' : 'rule_question_ignored',
      actor: 'ai',
      contentId: input.contentId,
      author: input.author,
      riskScore: decision?.riskScore,
      confidence: detected.confidence,
      category: 'rule_question',
      matchedRule: 'Community rules guidance',
      evidence: [
        `Detected ${detected.questionType.replace(/_/g, ' ')} question`,
        ...(isAbusive ? ['Auto-answer suppressed because the comment also contains abuse'] : []),
        ...detectionEvidence(detected),
      ],
      status: 'active',
      source: input.source ?? 'live',
    });
  }

  if (shouldAutoAnswer && realThingId(input.contentId)) {
    try {
      await reddit.submitComment({
        id: asThingId(input.contentId),
        text: question.answer,
      });
      await writeAuditLog({
        actionType: 'rule_question_auto_answer',
        actor: 'ai',
        contentId: input.contentId,
        author: input.author,
        riskScore: decision?.riskScore,
        confidence: detected.confidence,
        category: 'rule_question',
        matchedRule: 'Community rules guidance',
        evidence: [
          `Detected ${detected.questionType.replace(/_/g, ' ')} question`,
          ...detectionEvidence(detected),
        ],
        status: 'active',
        source: input.source ?? 'live',
      });
      await addTimelineEvent({
        title: 'Rule question answered',
        detail: `Answered ${detected.questionType.replace(/_/g, ' ')} from u/${input.author}`,
        severity: 'success',
        source: 'system',
      });
    } catch (error) {
      const drafted: RuleQuestion = {
        ...question,
        status: 'drafted',
      };
      await saveHashEntity(
        keys.questions(subredditId),
        keys.questionsIndex(subredditId),
        drafted.id,
        drafted,
        Date.parse(drafted.createdAt)
      );
      await writeAuditLog({
        actionType: 'rule_question_drafted_reply_failed',
        actor: 'system',
        contentId: input.contentId,
        author: input.author,
        riskScore: decision?.riskScore,
        confidence: detected.confidence,
        category: 'rule_question',
        matchedRule: 'Community rules guidance',
        evidence: [
          `Detected ${detected.questionType.replace(/_/g, ' ')} question`,
          ...detectionEvidence(detected),
          `Reply failed: ${error instanceof Error ? error.message : 'unknown Reddit API error'}`,
        ],
        status: 'active',
        source: input.source ?? 'live',
      });
      return drafted;
    }
  }

  return question;
};

export const listRuleQuestions = async (limit = 60) => {
  const { subredditId } = getScope();
  return listHashEntities<RuleQuestion>(
    keys.questions(subredditId),
    keys.questionsIndex(subredditId),
    limit
  );
};

export const getRuleQuestion = async (id: string) => {
  const { subredditId } = getScope();
  return getHashEntity<RuleQuestion>(keys.questions(subredditId), id);
};

const saveRuleQuestion = async (question: RuleQuestion) => {
  const { subredditId } = getScope();
  await saveHashEntity(
    keys.questions(subredditId),
    keys.questionsIndex(subredditId),
    question.id,
    question,
    Date.parse(question.createdAt)
  );
  return question;
};

export const approveRuleQuestionAnswer = async (id: string) => {
  const question = await getRuleQuestion(id);
  if (!question) throw new Error('Rule question not found');

  if (question.status !== 'answered' && realThingId(question.contentId)) {
    await reddit.submitComment({
      id: asThingId(question.contentId),
      text: question.answer,
    });
  }

  const next = await saveRuleQuestion({
    ...question,
    status: 'answered',
  });

  await writeAuditLog({
    actionType: 'rule_question_answer_approved',
    actor: 'moderator',
    contentId: question.contentId,
    author: question.author,
    confidence: question.confidence,
    category: 'rule_question',
    matchedRule: 'Community rules guidance',
    evidence: [`Approved answer for ${question.questionType.replace(/_/g, ' ')}`],
    status: 'active',
    source: 'live',
  });
  await addTimelineEvent({
    title: 'Rule answer approved',
    detail: `Moderator approved answer for u/${question.author}`,
    severity: 'success',
    source: 'system',
  });

  return next;
};
