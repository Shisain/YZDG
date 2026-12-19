export type Platform = 'netease' | 'bilibili';

export interface SearchResult {
  platform: Platform;
  sourceId: string;
  title: string;
  artist?: string | null;
  coverUrl?: string | null;
  sourceUrl: string;
}

export interface ResolveResult {
  url: string | null;
  format: string | null;
  expiresAt: string | null;
  source: string;
  ytDlpCommand: string;
  note?: string;
}