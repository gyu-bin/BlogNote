export type PublisherTopic = "food" | "travel" | "festival";

export type PublisherBlock =
  | { type: "text"; text: string }
  | { type: "image"; path: string; caption?: string; privacy_reviewed?: boolean }
  | { type: "map"; query: string; name?: string; address?: string };

export type PublisherSource = {
  type: string;
  url: string;
  checked_at: string;
};

export type PublisherDraft = {
  version: number;
  topic?: PublisherTopic;
  blog_id: string;
  title: string;
  visibility: "private";
  tags: string[];
  source_dir?: string;
  source_note?: string;
  sources?: PublisherSource[];
  blocks: PublisherBlock[];
  missing_facts: string[];
};

export type VisitSummary = {
  name: string;
  topic: PublisherTopic | null;
  title: string;
  photoCount: number;
  hasDraft: boolean;
  hasNote: boolean;
  textBlocks: number;
  updatedAt: string | null;
  thumbnail: string | null;
};

export const TOPIC_LABELS: Record<PublisherTopic, string> = {
  food: "맛집",
  travel: "여행",
  festival: "축제",
};
