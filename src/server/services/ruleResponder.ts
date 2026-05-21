import type { ContentDecision, NewContentInput, RuleQuestion } from '../../shared/types';
import { getScope, keys } from '../storage/keys';
import {
  listHashEntities,
  makeId,
  nowIso,
  saveHashEntity,
} from '../storage/redisRepository';
import { getPolicy } from './policyService';

const patterns = [
  { type: 'removed_post', match: /why (was|is) my (post|comment) removed/i },
  { type: 'flair_help', match: /which flair|what flair|flair should/i },
  { type: 'link_rules', match: /can i post (a )?link|are links allowed/i },
  { type: 'warning_help', match: /why did i get warned|what rule did i break/i },
  { type: 'approval_help', match: /mods approve|can mods approve|approve my post/i },
];

export const detectRuleQuestion = (text: string) => {
  const found = patterns.find((pattern) => pattern.match.test(text));
  if (!found) return undefined;
  const confidence = found.type === 'removed_post' || found.type === 'warning_help' ? 0.93 : 0.82;
  return { questionType: found.type, confidence };
};

export const buildRuleAnswer = (questionType: string) => {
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
  return 'Hi! Your post appears related to a community rule or moderation action. Please review the subreddit rules, add context if you repost, and message the moderators if you think a decision was a mistake.';
};

export const maybeCreateRuleQuestion = async (
  input: NewContentInput,
  decision?: ContentDecision
) => {
  const detected = detectRuleQuestion(input.text);
  if (!detected) return undefined;

  const policy = await getPolicy();
  const status: RuleQuestion['status'] =
    detected.confidence * 100 >= policy.ruleQuestionAutoReplyThreshold
      ? 'answered'
      : detected.confidence >= 0.7
        ? 'drafted'
        : 'ignored';

  const { subredditId } = getScope();
  const question: RuleQuestion = {
    id: makeId('question'),
    contentId: input.contentId,
    author: input.author,
    questionType: detected.questionType,
    excerpt: input.text.slice(0, 220),
    answer: buildRuleAnswer(detected.questionType),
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
