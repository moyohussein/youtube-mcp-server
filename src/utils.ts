const BRAND_KEYWORDS = [
  'official', 'records', 'vevo', 'music', 'news', 'network',
  'media', 'trailer', 'trailers', 'studio', 'studios', 'tv', 'television',
  'clips', 'highlights', 'publisher', 'developer', 'esports', 'radio', 'topic',
];

const CREATOR_KEYWORDS = [
  'i play', 'my channel', 'my videos', 'my content',
  'i upload', "let's play", 'lets play', 'streamer', 'content creator', 'creator', 'reviewer',
];

export function buildChannelUrl(channelId?: string | null, customUrl?: string | null): string | null {
  if (customUrl) return `https://www.youtube.com/${customUrl}`;
  if (channelId) return `https://www.youtube.com/channel/${channelId}`;
  return null;
}

export function classifyChannel(channel: {
  snippet?: { title?: string; description?: string };
  brandingSettings?: { channel?: { title?: string; description?: string } };
}): {
  channelTypeHeuristic: 'creator' | 'brand_or_media' | 'unknown';
  brandKeywordHits: number;
  creatorKeywordHits: number;
  heuristicConfidence: 'high' | 'medium' | 'low';
} {
  const title = (channel.snippet?.title ?? channel.brandingSettings?.channel?.title ?? '').toLowerCase();
  const description = (channel.snippet?.description ?? channel.brandingSettings?.channel?.description ?? '').toLowerCase();
  const text = `${title} ${description}`;

  const brandKeywordHits = BRAND_KEYWORDS.filter(kw => text.includes(kw)).length;
  const creatorKeywordHits = CREATOR_KEYWORDS.filter(kw => text.includes(kw)).length;

  let channelTypeHeuristic: 'creator' | 'brand_or_media' | 'unknown';
  if (creatorKeywordHits > brandKeywordHits) {
    channelTypeHeuristic = 'creator';
  } else if (brandKeywordHits > creatorKeywordHits) {
    channelTypeHeuristic = 'brand_or_media';
  } else {
    channelTypeHeuristic = 'unknown';
  }

  const totalHits = brandKeywordHits + creatorKeywordHits;
  const heuristicConfidence: 'high' | 'medium' | 'low' = totalHits >= 4 ? 'high' : totalHits >= 2 ? 'medium' : 'low';

  return { channelTypeHeuristic, brandKeywordHits, creatorKeywordHits, heuristicConfidence };
}

export function inSubscriberRange(
  subscriberCount: number | undefined | null,
  minSubscribers?: number,
  maxSubscribers?: number,
): boolean {
  if (subscriberCount == null) return !minSubscribers && !maxSubscribers;
  if (minSubscribers != null && subscriberCount < minSubscribers) return false;
  if (maxSubscribers != null && subscriberCount > maxSubscribers) return false;
  return true;
}

export function isAfter(dateValue?: string | null, threshold?: string): boolean {
  if (!dateValue || !threshold) return true;
  return new Date(dateValue).getTime() > new Date(threshold).getTime();
}

export function isBefore(dateValue?: string | null, threshold?: string): boolean {
  if (!dateValue || !threshold) return true;
  return new Date(dateValue).getTime() < new Date(threshold).getTime();
}

export function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const n = parseInt(value, 10);
    if (!isNaN(n)) return n;
  }
  return undefined;
}

export function extractEmails(text: string): string[] {
  const emailRegex = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
  return [...new Set(Array.from(text.matchAll(emailRegex), m => m[0]))];
}

export function extractContactLinks(text: string): string[] {
  const urlRegex = /\bhttps?:\/\/[^\s<>"')]+/gi;
  return [...new Set(Array.from(text.matchAll(urlRegex), m => m[0]))];
}

export function normalizeChannel(
  channel: any,
  latestVideoPublishedAt?: string | null,
): any {
  const snippet = channel.snippet ?? {};
  const statistics = channel.statistics ?? {};
  const contentDetails = channel.contentDetails ?? {};

  const channelId = channel.id ?? snippet.channelId;
  const title = snippet.title ?? '';
  const description = snippet.description ?? '';
  const customUrl = snippet.customUrl ? `@${snippet.customUrl.replace('@', '')}` : null;
  const country = snippet.country ?? null;
  const defaultLanguage = snippet.defaultLanguage ?? null;
  const joinedAt = snippet.publishedAt ?? null;
  const uploadsPlaylistId = contentDetails.relatedPlaylists?.uploads ?? null;
  const subscriberCount = toNumber(statistics.subscriberCount) ?? 0;
  const videoCount = toNumber(statistics.videoCount) ?? 0;
  const viewCount = toNumber(statistics.viewCount) ?? 0;
  const emailsFound = extractEmails(description);
  const contactLinks = extractContactLinks(description);

  return {
    ...channel,
    latestVideoPublishedAt,
    normalizedMetadata: {
      channelId,
      title,
      description,
      customUrl,
      url: buildChannelUrl(channelId, customUrl),
      country,
      defaultLanguage,
      joinedAt,
      uploadsPlaylistId,
      subscriberCount,
      videoCount,
      viewCount,
      emailsFound,
      contactLinks,
      businessEmail: null,
      contactExtractionNote: 'YouTube Data API does not expose business email; only emails found in description are included.',
      ...classifyChannel(channel),
    },
  };
}

export function uniq<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export function parseSRT(srt: string): Array<{ index: number; timestamp: string; text: string }> {
  const blocks = srt.trim().split(/\n\n+/);
  return blocks.map(block => {
    const lines = block.split('\n');
    const index = parseInt(lines[0] ?? '0', 10);
    const timestamp = lines[1] ?? '';
    const text = lines.slice(2).join(' ').replace(/<[^>]*>/g, '').trim();
    return { index, timestamp, text };
  });
}

export function srtTimestampToMs(timestamp: string): number {
  const match = timestamp.match(/(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/);
  if (!match) return 0;
  return parseInt(match[1]!) * 3600000 + parseInt(match[2]!) * 60000 + parseInt(match[3]!) * 1000 + parseInt(match[4]!);
}

export function formatTimestamp(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
