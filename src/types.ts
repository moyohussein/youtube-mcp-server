export interface Env {
  YOUTUBE_MCP: DurableObjectNamespace;
  YOUTUBE_API_KEY: string;
  YOUTUBE_CACHE: KVNamespace;
  GOOGLE_OAUTH_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  YOUTUBE_TRANSCRIPT_LANG?: string;
}

export interface VideoParams {
  videoId: string;
  parts?: string[];
}

export interface SearchParams {
  query: string;
  maxResults?: number;
  order?: string;
  publishedAfter?: string;
  publishedBefore?: string;
  channelId?: string;
  uniqueChannels?: boolean;
  channelMinSubscribers?: number;
  channelMaxSubscribers?: number;
  channelLastUploadAfter?: string;
  channelLastUploadBefore?: string;
  creatorOnly?: boolean;
  sortBy?: 'relevance' | 'date' | 'subscribers_asc' | 'subscribers_desc' | 'indie_priority' | 'recent_activity';
}

export interface TrendingParams {
  regionCode?: string;
  maxResults?: number;
  videoCategoryId?: string;
}

export interface RelatedVideosParams {
  videoId: string;
  maxResults?: number;
}

export interface TranscriptParams {
  videoId: string;
  language?: string;
}

export interface SearchTranscriptParams {
  videoId: string;
  query: string;
  language?: string;
}

export interface ChannelParams {
  channelId: string;
}

export interface ChannelsParams {
  channelIds: string[];
  parts?: string[];
  includeLatestUpload?: boolean;
}

export interface ChannelSearchParams {
  query: string;
  maxResults?: number;
  order?: string;
  channelType?: string;
  minSubscribers?: number;
  maxSubscribers?: number;
  lastUploadAfter?: string;
  lastUploadBefore?: string;
  creatorOnly?: boolean;
  sortBy?: 'relevance' | 'subscribers_asc' | 'subscribers_desc' | 'indie_priority' | 'recent_activity';
}

export interface CreatorDiscoveryParams {
  query: string;
  maxResults?: number;
  order?: string;
  videoPublishedAfter?: string;
  videoPublishedBefore?: string;
  channelMinSubscribers?: number;
  channelMaxSubscribers?: number;
  channelLastUploadAfter?: string;
  channelLastUploadBefore?: string;
  creatorOnly?: boolean;
  sortBy?: 'relevance' | 'subscribers_asc' | 'subscribers_desc' | 'indie_priority' | 'recent_activity';
  sampleVideosPerChannel?: number;
}

export interface ChannelVideosParams {
  channelId: string;
  maxResults?: number;
}

export interface PlaylistParams {
  playlistId: string;
}

export interface PlaylistItemsParams {
  playlistId: string;
  maxResults?: number;
}

export interface YouTubeApiErrorBody {
  error?: {
    message?: string;
    code?: number;
    errors?: Array<{ reason?: string; message?: string }>;
  };
}

export interface YouTubePageInfo {
  totalResults?: number;
  resultsPerPage?: number;
}

export interface YouTubeListResponse<T> {
  kind: string;
  etag: string;
  items?: T[];
  pageInfo?: YouTubePageInfo;
  nextPageToken?: string;
  prevPageToken?: string;
}

export interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
  token_type: string;
}

export interface StoredGoogleToken {
  access_token: string;
  refresh_token?: string;
  expires_at: number;
}
