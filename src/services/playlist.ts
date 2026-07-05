import { youtubeApiRequest } from './youtube-client.js';
import type { Env, PlaylistParams, PlaylistItemsParams } from '../types.js';

export class PlaylistService {
  async getPlaylist(env: Env, { playlistId }: PlaylistParams) {
    const data = await youtubeApiRequest<any>(env, 'playlists', {
      part: ['snippet', 'contentDetails'],
      id: playlistId,
    });
    return data.items?.[0] ?? null;
  }

  async getPlaylistItems(env: Env, { playlistId, maxResults = 50 }: PlaylistItemsParams) {
    const data = await youtubeApiRequest<any>(env, 'playlistItems', {
      part: ['snippet', 'contentDetails'],
      playlistId,
      maxResults: Math.min(maxResults, 50),
    });
    return data.items ?? [];
  }

  async searchPlaylists(env: Env, { query, maxResults = 10 }: { query: string; maxResults?: number }) {
    const data = await youtubeApiRequest<any>(env, 'search', {
      part: ['snippet'],
      q: query,
      maxResults: Math.min(maxResults, 50),
      type: ['playlist'],
    });
    return data.items ?? [];
  }
}
