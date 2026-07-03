export type Event = {
  id: string;
  order_no: number | null;
  name: string;
  event_period: string | null;
  location: string | null;
  feature: string | null;
  search_volume: number | null;
  scheduled_date: string | null;
  is_uploaded: boolean;
  official_url: string | null;
  created_at: string;
  updated_at: string;
};

export type Draft = {
  id: string;
  event_id: string;
  title: string;
  content: string;
  missing_info: string[];
  poster_image_url: string | null;
  section_images: Record<string, string> | null;
  status: "draft" | "reviewed" | "uploaded";
  created_at: string;
};

export type OfficialInfo = {
  period: string;
  location: string;
  admission: string;
  lineup: string;
  hours: string;
  transport: string;
};

export type EventCandidate = {
  name: string;
  event_period: string;
  location: string;
  region: string;
  feature: string;
  search_volume: number;
  scheduled_date: string | null;
  official_url: string | null;
};

export type SearchEvent = {
  name: string;
  event_period: string;
  location: string;
  region: string;
  regionSource: string;
  feature: string;
  scheduled_date: string;
  event_end_date?: string;
  official_url: string | null;
  image_url?: string | null;
  visitkorea_url?: string | null;
  tel?: string | null;
  content_id?: string | null;
};

export type DraftEventInput = {
  name: string;
  event_period: string;
  location: string;
  region?: string;
  feature: string;
  scheduled_date?: string;
  official_url: string | null;
  image_url?: string | null;
  visitkorea_url?: string | null;
  tel?: string | null;
  content_id?: string | null;
};

export type LocalDraft = {
  id: string;
  event_name: string;
  title: string;
  content: string;
  missing_info: string[];
  status: "draft" | "reviewed" | "uploaded";
  created_at: string;
  poster_image_url?: string | null;
  section_images?: Record<string, string> | null;
  map_address?: string | null;
  map_query?: string | null;
  naver_map_url?: string | null;
  event_content_id?: string | null;
  event_official_url?: string | null;
  event_location?: string | null;
  event_region?: string | null;
  event_image_url?: string | null;
};
