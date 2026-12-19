export type InsightCategory = "pattern" | "turning_point" | "blind_spot";
export type ConfidenceLevel = "High" | "Medium" | "Low";

export interface EvidenceCitation {
  recordId?: string;
  quote: string;
  source: string;
  date: string;
}

export interface YearRecord {
  id: string;
  date: string; // YYYY-MM-DD or "Undated"
  source: string;
  text: string;
  tags: string[];
  isPrivate: boolean;
  createdAt?: string;
}

export interface InsightItem {
  id: string;
  category: InsightCategory;
  title: string;
  summary: string;
  confidence: ConfidenceLevel;
  evidence: EvidenceCitation[];
  evidenceNote: string;
  revisionNote?: string | null;
  updatedAt?: string;
}

export interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: EvidenceCitation[];
  evidenceNote?: string | null;
  createdAt?: string;
}

export interface PlanTheme {
  id: string;
  kind: "keep" | "stop" | "start";
  title: string;
  rationale: string;
  linkedInsightIds: string[];
}

export interface QuarterlyCommitment {
  id: string;
  quarter: "Q1" | "Q2" | "Q3" | "Q4";
  title: string;
  actionStep: string;
  linkedInsightIds: string[];
}

export interface NextYearPlan {
  themes: PlanTheme[];
  commitments: QuarterlyCommitment[];
  updatedAt?: string;
}

export interface StoryChapter {
  title: string;
  body: string;
  highlight?: string;
}

export interface ShareableStory {
  headline: string;
  subtitle: string;
  chapters: StoryChapter[];
  turningPoints: string[];
  lessonsLearned: string[];
  outlook: string;
  excludedPrivateRecords: number;
  excludedPrivateInsights: number;
  updatedAt?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface WorkspaceState {
  user: AuthUser;
  records: YearRecord[];
  insights: InsightItem[];
  messages: ChatMessageItem[];
  plan: NextYearPlan | null;
  story: ShareableStory | null;
  envStatus: {
    hasGeminiKey: boolean;
    hasDatabase: boolean;
  };
}
