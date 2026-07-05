import { youtubeApiRequest } from './youtube-client.js';
import { normalizeChannel, uniq, inSubscriberRange } from '../utils.js';
import type { Env, ChannelParams, ChannelsParams, ChannelSearchParams, CreatorDiscoveryParams, ChannelVideosParams } from '../types.js';

export class ChannelService {
  async getChannel(env: Env, { channelId }: ChannelParams) {
    const data = await youtubeApiRequest<any>(env, 'channels', {
      part: ['snippet', 'statistics', 'contentDetails', 'brandingSettings'],
      id: channelId,
    });
    const raw = data.items?.[0];
    if (!raw) return null;
    const latest = await this.getLatestVideoPublishedAt(env, channelId);
    return normalizeChannel(raw, latest);
  }

  async getChannels(env: Env, { channelIds, includeLatestUpload = true }: ChannelsParams) {
    const ids = uniq(channelIds);
    if (ids.length === 0) return [];

    const data = await youtubeApiRequest<any>(env, 'channels', {
      part: ['snippet', 'statistics', 'contentDetails', 'brandingSettings'],
      id: ids.join(','),
    });

    const rawChannels = data.items ?? [];

    const latestMap: Record<string, string | null> = {};
    if (includeLatestUpload) {
      const publishedAtMap = await this.getLatestVideoPublishedAtMap(env, rawChannels.map((c: any) => c.id));
      for (const [id, date] of Object.entries(publishedAtMap)) {
        latestMap[id] = date;
      }
    }

    return rawChannels.map((ch: any) => normalizeChannel(ch, latestMap[ch.id] ?? null));
  }

  async searchChannels(env: Env, params: ChannelSearchParams) {
    const { query, maxResults = 5, order = 'relevance', channelType,
      minSubscribers, maxSubscribers,
      creatorOnly = false, sortBy = 'relevance' } = params;

    const searchData = await youtubeApiRequest<any>(env, 'search', {
      part: ['snippet'],
      q: query,
      maxResults: 50,
      type: ['channel'],
      order,
    });

    let channelIds = uniq((searchData.items ?? []).map((i: any) => i.snippet?.channelId).filter(Boolean));

    const channelsData = await youtubeApiRequest<any>(env, 'channels', {
      part: ['snippet', 'statistics', 'contentDetails', 'brandingSettings'],
      id: channelIds.join(','),
    });

    let enriched = (channelsData.items ?? []).map((ch: any) => normalizeChannel(ch));

    const latestMap = await this.getLatestVideoPublishedAtMap(
      env,
      enriched.map((ch: any) => ch.normalizedMetadata.channelId),
    );

    enriched = enriched.map((ch: any) => ({
      ...ch,
      latestVideoPublishedAt: latestMap[ch.normalizedMetadata.channelId] ?? null,
    }));

    enriched = enriched.filter((ch: any) => {
      const meta = ch.normalizedMetadata;
      if (channelType && meta.channelTypeHeuristic !== channelType) return false;
      if (creatorOnly && meta.channelTypeHeuristic === 'brand_or_media') return false;
      if (!inSubscriberRange(meta.subscriberCount, minSubscribers, maxSubscribers)) return false;
      return true;
    });

    enriched = this.sortEnrichedChannels(enriched, sortBy);

    return enriched.slice(0, maxResults);
  }

  async findCreators(env: Env, params: CreatorDiscoveryParams) {
    const { query, maxResults = 10, order = 'relevance',
      videoPublishedAfter, videoPublishedBefore,
      channelMinSubscribers, channelMaxSubscribers,
      creatorOnly = false, sortBy = 'relevance',
      sampleVideosPerChannel = 3 } = params;

    const searchParams: Record<string, any> = {
      part: ['snippet'],
      q: query,
      maxResults: 50,
      type: ['video'],
      order,
    };
    if (videoPublishedAfter) searchParams.publishedAfter = videoPublishedAfter;
    if (videoPublishedBefore) searchParams.publishedBefore = videoPublishedBefore;

    const searchData = await youtubeApiRequest<any>(env, 'search', searchParams);
    const videoItems = searchData.items ?? [];

    const channelIds = uniq(videoItems.map((i: any) => i.snippet?.channelId).filter(Boolean));

    const channelsData = await youtubeApiRequest<any>(env, 'channels', {
      part: ['snippet', 'statistics', 'contentDetails', 'brandingSettings'],
      id: channelIds.join(','),
    });

    let enriched = (channelsData.items ?? []).map((ch: any) => normalizeChannel(ch));

    enriched = enriched.filter((ch: any) => {
      const meta = ch.normalizedMetadata;
      if (creatorOnly && meta.channelTypeHeuristic === 'brand_or_media') return false;
      if (!inSubscriberRange(meta.subscriberCount, channelMinSubscribers, channelMaxSubscribers)) return false;
      return true;
    });

    enriched = this.sortEnrichedChannels(enriched, sortBy);

    const result = await Promise.all(
      enriched.slice(0, maxResults).map(async (ch: any) => {
        const channelVideos = videoItems
          .filter((v: any) => v.snippet?.channelId === ch.normalizedMetadata.channelId)
          .slice(0, sampleVideosPerChannel);

        return {
          ...ch,
          sampleVideos: channelVideos,
        };
      })
    );

    return result;
  }

  async listVideos(env: Env, { channelId, maxResults = 50 }: ChannelVideosParams) {
      const data = await youtubeApiRequest<any>(env, 'search', {
      part: ['snippet'],
      channelId,
      maxResults: Math.min(maxResults, 50),
      type: ['video'],
      order: 'date',
    });
    return data.items ?? [];
  }

  async getStatistics(env: Env, { channelId }: ChannelParams) {
    const data = await youtubeApiRequest<any>(env, 'channels', {
      part: ['statistics'],
      id: channelId,
    });
    return data.items?.[0]?.statistics ?? null;
  }

  async getPlaylists(env: Env, { channelId, maxResults = 50 }: ChannelVideosParams) {
    const data = await youtubeApiRequest<any>(env, 'playlists', {
      part: ['snippet', 'contentDetails'],
      channelId,
      maxResults: Math.min(maxResults, 50),
    });
    return data.items ?? [];
  }

  private async getLatestVideoPublishedAt(env: Env, channelId: string): Promise<string | null> {
    try {
    const data = await youtubeApiRequest<any>(env, 'search', {
        part: ['snippet'],
        channelId,
        maxResults: 1,
        type: ['video'],
        order: 'date',
      });
      return data.items?.[0]?.snippet?.publishedAt ?? null;
    } catch {
      return null;
    }
  }

  private async getLatestVideoPublishedAtMap(env: Env, channelIds: string[]): Promise<Record<string, string | null>> {
    const map: Record<string, string | null> = {};
    await Promise.all(channelIds.map(async (id) => {
      map[id] = await this.getLatestVideoPublishedAt(env, id);
    }));
    return map;
  }

  private sortEnrichedChannels(channels: any[], sortBy: string): any[] {
    const sorted = [...channels];
    if (sortBy === 'subscribers_asc') {
      sorted.sort((a, b) => (a.normalizedMetadata?.subscriberCount ?? 0) - (b.normalizedMetadata?.subscriberCount ?? 0));
    } else if (sortBy === 'subscribers_desc') {
      sorted.sort((a, b) => (b.normalizedMetadata?.subscriberCount ?? 0) - (a.normalizedMetadata?.subscriberCount ?? 0));
    } else if (sortBy === 'indie_priority') {
      sorted.sort((a, b) => {
        const aIsCreator = a.normalizedMetadata?.channelTypeHeuristic === 'creator' ? 1 : 0;
        const bIsCreator = b.normalizedMetadata?.channelTypeHeuristic === 'creator' ? 1 : 0;
        return bIsCreator - aIsCreator;
      });
    }
    return sorted;
  }
}
