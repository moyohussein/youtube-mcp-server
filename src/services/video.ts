import { youtubeApiRequest } from './youtube-client.js';
import { normalizeChannel, uniq } from '../utils.js';
import type { Env, VideoParams, SearchParams, TrendingParams, RelatedVideosParams } from '../types.js';

export class VideoService {
  async getVideo(env: Env, { videoId, parts = ['snippet', 'contentDetails', 'statistics'] }: VideoParams) {
    const data = await youtubeApiRequest<any>(env, 'videos', {
      part: parts,
      id: videoId,
    });
    return data.items?.[0] ?? null;
  }

  async searchVideos(env: Env, params: SearchParams) {
    const {
      query, maxResults = 10, order = 'relevance',
      publishedAfter, publishedBefore, channelId,
      uniqueChannels = false,
      channelMinSubscribers, channelMaxSubscribers,
      channelLastUploadAfter, channelLastUploadBefore,
      creatorOnly = false, sortBy = 'relevance',
    } = params;

    const searchParams: Record<string, any> = {
      part: ['snippet'],
      q: query,
      maxResults: Math.min(maxResults, 50),
      type: ['video'],
      order,
    };
    if (publishedAfter) searchParams.publishedAfter = publishedAfter;
    if (publishedBefore) searchParams.publishedBefore = publishedBefore;
    if (channelId) searchParams.channelId = channelId;

    const data = await youtubeApiRequest<any>(env, 'search', searchParams);
    let items = data.items ?? [];

    if (channelMinSubscribers || channelMaxSubscribers || channelLastUploadAfter ||
        channelLastUploadBefore || creatorOnly || uniqueChannels || sortBy !== 'relevance') {
      const channelIds = uniq(items.map((i: any) => i.snippet?.channelId).filter(Boolean));

      if (channelIds.length > 0) {
        const channelsData = await youtubeApiRequest<any>(env, 'channels', {
          part: ['snippet', 'statistics', 'contentDetails'],
          id: channelIds.join(','),
        });
        const channelMap = new Map(
          (channelsData.items ?? []).map((c: any) => [c.id, normalizeChannel(c)])
        );

        items = items.filter((item: any) => {
          const ch = channelMap.get(item.snippet?.channelId);
          if (!ch) return true;
          const meta = ch.normalizedMetadata;

          if (creatorOnly && meta.channelTypeHeuristic === 'brand_or_media') return false;
          if (!inRange(meta.subscriberCount, channelMinSubscribers, channelMaxSubscribers)) return false;
          return true;
        });

        if (sortBy === 'subscribers_asc') {
          items.sort((a: any, b: any) => {
            const aSub = channelMap.get(a.snippet?.channelId)?.normalizedMetadata?.subscriberCount ?? 0;
            const bSub = channelMap.get(b.snippet?.channelId)?.normalizedMetadata?.subscriberCount ?? 0;
            return aSub - bSub;
          });
        } else if (sortBy === 'subscribers_desc') {
          items.sort((a: any, b: any) => {
            const aSub = channelMap.get(a.snippet?.channelId)?.normalizedMetadata?.subscriberCount ?? 0;
            const bSub = channelMap.get(b.snippet?.channelId)?.normalizedMetadata?.subscriberCount ?? 0;
            return bSub - aSub;
          });
        }

        if (uniqueChannels) {
          const seen = new Set<string>();
          items = items.filter((item: any) => {
            const id = item.snippet?.channelId;
            if (seen.has(id)) return false;
            seen.add(id);
            return true;
          });
        }
      }
    }

    return items.slice(0, maxResults);
  }

  async getVideoStats(env: Env, { videoId }: { videoId: string }) {
    const data = await youtubeApiRequest<any>(env, 'videos', {
      part: ['statistics'],
      id: videoId,
    });
    return data.items?.[0]?.statistics ?? null;
  }

  async getTrendingVideos(env: Env, { regionCode = 'US', maxResults = 10, videoCategoryId = '' }: TrendingParams) {
    const params: Record<string, any> = {
      part: ['snippet', 'statistics', 'contentDetails'],
      chart: 'mostPopular',
      regionCode,
      maxResults: Math.min(maxResults, 50),
    };
    if (videoCategoryId) params.videoCategoryId = videoCategoryId;

    const data = await youtubeApiRequest<any>(env, 'videos', params);
    return data.items ?? [];
  }

  async getRelatedVideos(env: Env, { videoId, maxResults = 10 }: RelatedVideosParams) {
    const videoData = await youtubeApiRequest<any>(env, 'videos', {
      part: ['snippet'],
      id: videoId,
    });
    const video = videoData.items?.[0];
    if (!video?.snippet?.channelId) return [];

    const data = await youtubeApiRequest<any>(env, 'search', {
      part: ['snippet'],
      channelId: video.snippet.channelId,
      type: ['video'],
      order: 'date',
      maxResults: Math.min(maxResults + 1, 50),
    });
    return (data.items ?? []).filter((i: any) => i.id?.videoId !== videoId).slice(0, maxResults);
  }
}

function inRange(value: number, min?: number, max?: number): boolean {
  if (min != null && value < min) return false;
  if (max != null && value > max) return false;
  return true;
}
