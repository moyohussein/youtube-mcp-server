import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { McpAgent } from 'agents/mcp';
import { VideoService } from './services/video.js';
import { TranscriptService } from './services/transcript.js';
import { ChannelService } from './services/channel.js';
import { PlaylistService } from './services/playlist.js';
import { setWaitUntil } from './services/youtube-client.js';
import type { Env } from './types.js';

type State = Record<string, never>;

export class YoutubeMcpServer extends McpAgent<Env, State, {}> {
  private videoService = new VideoService();
  private transcriptService = new TranscriptService();
  private channelService = new ChannelService();
  private playlistService = new PlaylistService();

  server = new McpServer({
    name: 'YouTube MCP Server',
    version: '2.0.0',
  });

  async init() {
    setWaitUntil(this.ctx.waitUntil.bind(this.ctx));

    this.server.registerTool(
      'videos_getVideo',
      {
        description: 'Get detailed information about a specific YouTube video, including title, description, statistics, and content details.',
        inputSchema: z.object({
          videoId: z.string().describe('The YouTube video ID'),
          parts: z.array(z.string()).optional().describe('Parts to include (e.g., snippet, statistics, contentDetails)'),
        }),
      },
      async ({ videoId, parts }) => {
        const result = await this.videoService.getVideo(this.env, { videoId, parts });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'videos_searchVideos',
      {
        description: 'Search for YouTube videos with optional channel-level filtering by subscriber count, upload recency, and creator status.',
        inputSchema: z.object({
          query: z.string().describe('Search query'),
          maxResults: z.number().min(1).max(50).optional().describe('Maximum results (max 50)'),
          order: z.enum(['relevance', 'date', 'rating', 'viewCount']).optional().describe('Sort order'),
          publishedAfter: z.string().optional().describe('ISO 8601 date; only return videos published after this date'),
          publishedBefore: z.string().optional().describe('ISO 8601 date; only return videos published before this date'),
          channelId: z.string().optional().describe('Only return videos from this channel'),
          uniqueChannels: z.boolean().optional().describe('Deduplicate results by channel'),
          channelMinSubscribers: z.number().min(0).optional().describe('Minimum channel subscriber count'),
          channelMaxSubscribers: z.number().min(0).optional().describe('Maximum channel subscriber count'),
          creatorOnly: z.boolean().optional().describe('Only include creator channels (vs brand/media)'),
          sortBy: z.enum(['relevance', 'date', 'subscribers_asc', 'subscribers_desc', 'indie_priority', 'recent_activity']).optional().describe('Sort results by channel metrics'),
        }),
      },
      async (args) => {
        const result = await this.videoService.searchVideos(this.env, args);
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'videos_getVideoStats',
      {
        description: 'Get view count, like count, comment count, and other statistics for a video.',
        inputSchema: z.object({
          videoId: z.string().describe('The YouTube video ID'),
        }),
      },
      async ({ videoId }) => {
        const result = await this.videoService.getVideoStats(this.env, { videoId });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'videos_getTrendingVideos',
      {
        description: 'Get currently trending YouTube videos for a region.',
        inputSchema: z.object({
          regionCode: z.string().optional().describe('ISO 3166-1 alpha-2 region code (e.g., US, GB, JP)'),
          maxResults: z.number().min(1).max(50).optional().describe('Maximum results (max 50)'),
          videoCategoryId: z.string().optional().describe('Filter by category ID (e.g., 20 for gaming, 10 for music)'),
        }),
      },
      async (args) => {
        const result = await this.videoService.getTrendingVideos(this.env, args);
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'videos_getRelatedVideos',
      {
        description: 'Find videos related to a given video, similar to the "Up Next" suggestions.',
        inputSchema: z.object({
          videoId: z.string().describe('The YouTube video ID to find related videos for'),
          maxResults: z.number().min(1).max(50).optional().describe('Maximum results (max 50)'),
        }),
      },
      async ({ videoId, maxResults }) => {
        const result = await this.videoService.getRelatedVideos(this.env, { videoId, maxResults });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'transcripts_getTranscript',
      {
        description: 'Retrieve the transcript/captions for a YouTube video. Requires Google OAuth to be configured.',
        inputSchema: z.object({
          videoId: z.string().describe('The YouTube video ID'),
          language: z.string().optional().describe('Language code (e.g., en, es, fr). Defaults to YOUTUBE_TRANSCRIPT_LANG or en.'),
        }),
      },
      async ({ videoId, language }) => {
        const result = await this.transcriptService.getTranscript(this.env, { videoId, language });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'transcripts_searchTranscript',
      {
        description: 'Search within a video transcript for specific keywords or phrases.',
        inputSchema: z.object({
          videoId: z.string().describe('The YouTube video ID'),
          query: z.string().describe('Search term to find in the transcript'),
          language: z.string().optional().describe('Language code (e.g., en, es, fr)'),
        }),
      },
      async ({ videoId, query, language }) => {
        const result = await this.transcriptService.searchTranscript(this.env, { videoId, query, language });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'transcripts_getTimestampedTranscript',
      {
        description: 'Get a video transcript with human-readable timestamps (e.g., "2:35").',
        inputSchema: z.object({
          videoId: z.string().describe('The YouTube video ID'),
          language: z.string().optional().describe('Language code (e.g., en, es, fr)'),
        }),
      },
      async ({ videoId, language }) => {
        const result = await this.transcriptService.getTimestampedTranscript(this.env, { videoId, language });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'channels_getChannel',
      {
        description: 'Get detailed information about a YouTube channel, including subscriber count, video count, and description.',
        inputSchema: z.object({
          channelId: z.string().describe('The YouTube channel ID'),
        }),
      },
      async ({ channelId }) => {
        const result = await this.channelService.getChannel(this.env, { channelId });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'channels_getChannels',
      {
        description: 'Get information for multiple YouTube channels in a single call.',
        inputSchema: z.object({
          channelIds: z.array(z.string()).describe('Array of YouTube channel IDs'),
          parts: z.array(z.string()).optional().describe('Parts to include'),
          includeLatestUpload: z.boolean().optional().describe('Include the publish date of each channel\'s latest video'),
        }),
      },
      async ({ channelIds, parts, includeLatestUpload }) => {
        const result = await this.channelService.getChannels(this.env, { channelIds, parts, includeLatestUpload });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'channels_searchChannels',
      {
        description: 'Search for YouTube channels with optional subscriber count and creator-type filtering.',
        inputSchema: z.object({
          query: z.string().describe('Search query'),
          maxResults: z.number().min(1).max(50).optional().describe('Maximum results (max 50)'),
          order: z.string().optional().describe('Sort order (relevance, date)'),
          channelType: z.string().optional().describe('Filter by channel type heuristic'),
          minSubscribers: z.number().min(0).optional().describe('Minimum subscriber count'),
          maxSubscribers: z.number().min(0).optional().describe('Maximum subscriber count'),
          lastUploadAfter: z.string().optional().describe('ISO 8601 date; channel must have uploaded after this'),
          lastUploadBefore: z.string().optional().describe('ISO 8601 date; channel must have uploaded before this'),
          creatorOnly: z.boolean().optional().describe('Only include creator channels (vs brand/media)'),
          sortBy: z.enum(['relevance', 'subscribers_asc', 'subscribers_desc', 'indie_priority', 'recent_activity']).optional().describe('Sort by channel metrics'),
        }),
      },
      async (args) => {
        const result = await this.channelService.searchChannels(this.env, args);
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'channels_findCreators',
      {
        description: 'Discover content creators matching a topic. Searches videos, groups by channel, and returns enriched creator profiles with sample videos.',
        inputSchema: z.object({
          query: z.string().describe('Topic or search query to find creators'),
          maxResults: z.number().min(1).max(50).optional().describe('Maximum number of creators'),
          order: z.string().optional().describe('Search result ordering'),
          videoPublishedAfter: z.string().optional().describe('ISO 8601 date; only consider videos published after this'),
          videoPublishedBefore: z.string().optional().describe('ISO 8601 date; only consider videos published before this'),
          channelMinSubscribers: z.number().min(0).optional().describe('Minimum channel subscriber count'),
          channelMaxSubscribers: z.number().min(0).optional().describe('Maximum channel subscriber count'),
          creatorOnly: z.boolean().optional().describe('Only include creator channels (vs brand/media)'),
          sortBy: z.enum(['relevance', 'subscribers_asc', 'subscribers_desc', 'indie_priority', 'recent_activity']).optional().describe('Sort by channel metrics'),
          sampleVideosPerChannel: z.number().min(1).max(10).optional().describe('Number of sample videos to include per creator'),
        }),
      },
      async (args) => {
        const result = await this.channelService.findCreators(this.env, args);
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'channels_listVideos',
      {
        description: 'List the most recent videos from a YouTube channel.',
        inputSchema: z.object({
          channelId: z.string().describe('The YouTube channel ID'),
          maxResults: z.number().min(1).max(50).optional().describe('Maximum number of videos (max 50)'),
        }),
      },
      async ({ channelId, maxResults }) => {
        const result = await this.channelService.listVideos(this.env, { channelId, maxResults });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'channels_getStatistics',
      {
        description: 'Get subscriber count, video count, and total view count for a channel.',
        inputSchema: z.object({
          channelId: z.string().describe('The YouTube channel ID'),
        }),
      },
      async ({ channelId }) => {
        const result = await this.channelService.getStatistics(this.env, { channelId });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'channels_getPlaylists',
      {
        description: 'Get all playlists created by a YouTube channel.',
        inputSchema: z.object({
          channelId: z.string().describe('The YouTube channel ID'),
          maxResults: z.number().min(1).max(50).optional().describe('Maximum results (max 50)'),
        }),
      },
      async ({ channelId, maxResults }) => {
        const result = await this.channelService.getPlaylists(this.env, { channelId, maxResults });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'playlists_getPlaylist',
      {
        description: 'Get details about a YouTube playlist, including title, description, and video count.',
        inputSchema: z.object({
          playlistId: z.string().describe('The YouTube playlist ID'),
        }),
      },
      async ({ playlistId }) => {
        const result = await this.playlistService.getPlaylist(this.env, { playlistId });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'playlists_getPlaylistItems',
      {
        description: 'List all items (videos) in a YouTube playlist.',
        inputSchema: z.object({
          playlistId: z.string().describe('The YouTube playlist ID'),
          maxResults: z.number().min(1).max(50).optional().describe('Maximum results (max 50)'),
        }),
      },
      async ({ playlistId, maxResults }) => {
        const result = await this.playlistService.getPlaylistItems(this.env, { playlistId, maxResults });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );

    this.server.registerTool(
      'playlists_searchPlaylists',
      {
        description: 'Search for public YouTube playlists matching a query.',
        inputSchema: z.object({
          query: z.string().describe('Search query'),
          maxResults: z.number().min(1).max(50).optional().describe('Maximum results (max 50)'),
        }),
      },
      async ({ query, maxResults }) => {
        const result = await this.playlistService.searchPlaylists(this.env, { query, maxResults });
        return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
      },
    );
  }
}
