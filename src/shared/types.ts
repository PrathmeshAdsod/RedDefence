export type ModerationMode =
  | 'observe'
  | 'assist'
  | 'warn'
  | 'autopilot'
  | 'emergency';

export type CommunityPreset =
  | 'sports'
  | 'news'
  | 'support'
  | 'meme'
  | 'career'
  | 'custom';

export type TonePreset = 'strict' | 'balanced' | 'relaxed';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type ThreatLevel = 'stable' | 'heated' | 'under_attack';
export type ContentType = 'post' | 'comment';
export type DecisionStatus = 'active' | 'review' | 'rolled_back' | 'ignored';
export type Actor = 'ai' | 'moderator' | 'system';
export type DuplicateStatus = 'open' | 'reviewed' | 'removed' | 'ignored';
export type ThreadStatus = 'stable' | 'heated' | 'under_attack';
export type RuleQuestionStatus = 'answered' | 'drafted' | 'ignored';
export type AiProvider = 'openai' | 'groq' | 'fallback';

export type ModeratorAccess = {
  isModerator: boolean;
  username?: string | undefined;
  subredditName: string;
  reason?: 'not_signed_in' | 'not_subreddit_moderator' | 'moderator_check_failed' | undefined;
};

export type PolicyConfig = {
  subredditId: string;
  mode: ModerationMode;
  toxicityAutoRemoveThreshold: number;
  warningThreshold: number;
  duplicateAutoRemoveThreshold: number;
  ruleQuestionAutoReplyThreshold: number;
  warningCooldownMinutes: number;
  emergencyShieldDurationMinutes: number;
  communityPreset: CommunityPreset;
  tone: TonePreset;
  strictnessPreset: 'shadow' | 'standard' | 'strict' | 'custom';
  civilityReminderEnabled: boolean;
  updatedAt: string;
};

export type AiDecision = {
  risk_score: number;
  confidence: number;
  category: string;
  matched_rule: string;
  recommended_action: string;
  evidence: string[];
  safe_warning_reply: string;
  needs_human_review: boolean;
};

export type ContentDecision = {
  id: string;
  contentId: string;
  contentType: ContentType;
  author: string;
  subredditId: string;
  subredditName?: string | undefined;
  threadId?: string | undefined;
  threadTitle?: string | undefined;
  textHash: string;
  excerpt: string;
  riskScore: number;
  confidence: number;
  category: string;
  matchedRule?: string | undefined;
  evidence: string[];
  recommendedAction: string;
  actionTaken: string;
  status: DecisionStatus;
  permalink?: string | undefined;
  createdAt: string;
  duplicateClusterId?: string | undefined;
  aiProvider?: AiProvider | undefined;
  source: 'live';
};

export type ThreadQueueGroup = {
  threadId: string;
  title: string;
  status: ThreadStatus;
  riskScore: number;
  topCategory: string;
  suggestedAction: string;
  totalItems: number;
  reviewItems: number;
  safeItems: number;
  highRiskItems: number;
  ruleQuestions: number;
  duplicateClusters: number;
  latestAt: string;
  aiProvider: AiProvider | 'mixed';
  topDecisions: ContentDecision[];
};

export type UserRiskProfile = {
  username: string;
  subredditId: string;
  riskScore: number;
  riskLevel: RiskLevel;
  toxicFlags: number;
  duplicateFlags: number;
  warnings: number;
  removals: number;
  ignoredWarnings: number;
  approvedSignals: number;
  positiveSignals: string[];
  topReasons: string[];
  recommendation: string;
  trusted: boolean;
  updatedAt: string;
  lastActionAt?: string | undefined;
};

export type DuplicateCluster = {
  id: string;
  normalizedText: string;
  sampleText: string;
  size: number;
  users: string[];
  contentIds: string[];
  threadId?: string | undefined;
  threadTitle?: string | undefined;
  riskScore: number;
  status: DuplicateStatus;
  createdAt: string;
  updatedAt: string;
};

export type ThreadRisk = {
  threadId: string;
  title: string;
  status: ThreadStatus;
  riskScore: number;
  toxicityCount: number;
  duplicateClusterCount: number;
  riskyUsersActive: number;
  newUserSpike: number;
  trend: number[];
  suggestedAction: string;
  updatedAt: string;
};

export type AuditLogEntry = {
  id: string;
  timestamp: string;
  actionType: string;
  actor: Actor;
  contentId?: string | undefined;
  author?: string | undefined;
  riskScore?: number | undefined;
  confidence?: number | undefined;
  category?: string | undefined;
  matchedRule?: string | undefined;
  evidence?: string[] | undefined;
  status: 'active' | 'rolled_back';
  rollbackReason?: string | undefined;
  source: 'live';
};

export type RuleQuestion = {
  id: string;
  contentId: string;
  author: string;
  questionType: string;
  excerpt: string;
  answer: string;
  confidence: number;
  status: RuleQuestionStatus;
  createdAt: string;
  source: 'live';
};

export type IncidentTimelineEvent = {
  id: string;
  timestamp: string;
  title: string;
  detail: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
  source: 'live' | 'system';
};

export type Briefing = {
  communityStatus: string;
  commentsAnalyzed: number;
  highConfidenceRemoved: number;
  warningsSent: number;
  duplicateClustersBlocked: number;
  ruleQuestionsAnswered: number;
  modHoursSaved: number;
  topIssue: string;
  recommendedAction: string;
  generatedAt: string;
  source: 'live' | 'mixed';
};

export type EmergencyShieldState = {
  active: boolean;
  activatedAt?: string | undefined;
  expiresAt?: string | undefined;
  durationMinutes: number;
  incidentId?: string | undefined;
  actionsTaken: number;
};

export type DashboardStats = {
  subredditName: string;
  threatLevel: ThreatLevel;
  commentsAnalyzed: number;
  riskyUsers: number;
  duplicateSwarms: number;
  autoActions: number;
  modTimeSavedHours: number;
  currentMode: ModerationMode;
  aiStatus: 'ready' | 'fallback' | 'offline' | 'groq';
  emergencyShield: EmergencyShieldState;
};

export type DashboardResponse = {
  stats: DashboardStats;
  policy: PolicyConfig;
  liveFeed: ContentDecision[];
  threadQueue: ThreadQueueGroup[];
  riskyUsers: UserRiskProfile[];
  threads: ThreadRisk[];
  duplicateClusters: DuplicateCluster[];
  briefing: Briefing;
  timeline: IncidentTimelineEvent[];
};

export type ActionRequest = {
  decisionId?: string | undefined;
  contentId?: string | undefined;
  reason?: string | undefined;
  replyText?: string | undefined;
  actor?: Actor | undefined;
};

export type AskRedDefenceRequest = {
  question: string;
};

export type AskRedDefenceResponse = {
  answer: string;
  citedSignals: string[];
  recommendedAction?: string | undefined;
};

export type AiConfigStatus = {
  provider: 'groq' | 'openai' | 'fallback';
  model: string;
  hasGroqKey: boolean;
  hasOpenAiKey: boolean;
  keySource: 'devvit_settings' | 'reddefence_settings' | 'env' | 'none';
  updatedAt?: string | undefined;
};

export type SaveAiConfigRequest = {
  provider?: 'groq' | 'openai';
  model?: string;
  groqKey?: string;
  openAiKey?: string;
};

export type NewContentInput = {
  contentId: string;
  contentType: ContentType;
  author: string;
  subredditId: string;
  subredditName?: string;
  threadId?: string | undefined;
  threadTitle?: string | undefined;
  text: string;
  permalink?: string | undefined;
  createdAt?: string | undefined;
  source?: 'live';
};

export type ShadowPreview = {
  sampleSize: number;
  wouldRemove: number;
  wouldWarn: number;
  wouldReview: number;
  wouldAnswer: number;
  estimatedHoursSaved: number;
};
