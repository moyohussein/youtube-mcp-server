import { youtubeApiRequest, getStoredGoogleToken, fetchWithOAuth } from './youtube-client.js';
import { parseSRT, srtTimestampToMs, formatTimestamp } from '../utils.js';
import type { Env, TranscriptParams, SearchTranscriptParams } from '../types.js';

export class TranscriptService {
  async getTranscript(env: Env, { videoId, language = env.YOUTUBE_TRANSCRIPT_LANG || 'en' }: TranscriptParams) {
    const token = await getStoredGoogleToken(env);
    if (!token) {
      return {
        error: 'oauth_required',
        message: 'Google OAuth is required for transcripts. Visit /auth/google to authorize.',
        videoId,
      };
    }

    const captionsData = await youtubeApiRequest<any>(env, 'captions', {
      part: ['snippet'],
      videoId,
    }, 3600);

    const tracks = captionsData.items ?? [];
    const track = tracks.find((t: any) => t.snippet?.language === language)
      ?? tracks.find((t: any) => t.snippet?.language?.startsWith(language.split('-')[0]!))
      ?? tracks[0];

    if (!track) {
      return { error: 'no_captions', message: `No captions found for video ${videoId}`, videoId };
    }

    const captionId = track.id;
    const downloadUrl = `https://www.googleapis.com/youtube/v3/captions/${captionId}?tfmt=srt`;
    const response = await fetchWithOAuth(downloadUrl, token.access_token);

    if (!response.ok) {
      return { error: 'captions_download_failed', message: 'Failed to download captions', videoId };
    }

    const srtText = await response.text();
    const parsed = parseSRT(srtText);
    const transcript = parsed.map(entry => ({
      text: entry.text,
      offset: srtTimestampToMs(entry.timestamp),
      duration: 0,
    }));

    return { videoId, language, transcript };
  }

  async searchTranscript(env: Env, { videoId, query, language = 'en' }: SearchTranscriptParams) {
    const result = await this.getTranscript(env, { videoId, language });

    if ('error' in result) return result;

    const matches = result.transcript.filter(
      (item: any) => item.text.toLowerCase().includes(query.toLowerCase()),
    );

    return {
      videoId,
      query,
      matches,
      totalMatches: matches.length,
    };
  }

  async getTimestampedTranscript(env: Env, { videoId, language = 'en' }: TranscriptParams) {
    const result = await this.getTranscript(env, { videoId, language });

    if ('error' in result) return result;

    const timestampedTranscript = result.transcript.map((item: any) => ({
      timestamp: formatTimestamp(item.offset),
      text: item.text,
      startTimeMs: item.offset,
      durationMs: item.duration,
    }));

    return { videoId, language, timestampedTranscript };
  }
}
