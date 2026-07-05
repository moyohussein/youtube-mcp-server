import { sha256Hex } from '../utils.js';
import type { YouTubeListResponse, YouTubeApiErrorBody, Env } from '../types.js';

export class YouTubeApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly reason?: string,
  ) {
    super(message);
    this.name = 'YouTubeApiError';
  }
}

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';

const CACHE_TTL: Record<string, number> = {
  search: 3600,
  videos: 86400,
  channels: 86400,
  playlists: 86400,
  playlistItems: 3600,
  captions: 86400,
};

function getCacheTTL(endpoint: string): number | undefined {
  for (const [key, ttl] of Object.entries(CACHE_TTL)) {
    if (endpoint.includes(key)) return ttl;
  }
  return undefined;
}

type ParamValue = string | string[] | number | boolean | undefined;

export async function youtubeApiRequest<T>(
  env: Env,
  endpoint: string,
  params: Record<string, ParamValue>,
  cacheTTLOverride?: number,
): Promise<YouTubeListResponse<T>> {
  const url = new URL(`${YOUTUBE_API_BASE}/${endpoint}`);
  url.searchParams.set('key', env.YOUTUBE_API_KEY);

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      url.searchParams.set(key, value.join(','));
    } else {
      url.searchParams.set(key, String(value));
    }
  }

  const urlStr = url.toString();
  const cacheTTL = cacheTTLOverride ?? getCacheTTL(endpoint);

  if (cacheTTL && env.YOUTUBE_CACHE) {
    const cacheKey = await sha256Hex(urlStr);
    const cached = await env.YOUTUBE_CACHE.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as YouTubeListResponse<T>;
    }
  }

  const response = await fetch(urlStr);

  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as YouTubeApiErrorBody;
    const message = body.error?.message ?? response.statusText;
    const reason = body.error?.errors?.[0]?.reason;
    throw new YouTubeApiError(message, response.status, reason);
  }

  const data = await response.json<YouTubeListResponse<T>>();

  if (cacheTTL && env.YOUTUBE_CACHE) {
    const cacheKey = await sha256Hex(urlStr);
    ctxWaitUntil(env.YOUTUBE_CACHE.put(cacheKey, JSON.stringify(data), { expirationTtl: cacheTTL }));
  }

  return data;
}

let _waitUntil: (p: Promise<unknown>) => void = () => {};

export function setWaitUntil(waitUntil: (p: Promise<unknown>) => void): void {
  _waitUntil = waitUntil;
}

function ctxWaitUntil(p: Promise<unknown>): void {
  _waitUntil(p);
}

export async function fetchWithOAuth(
  url: string,
  accessToken: string,
): Promise<Response> {
  return fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export async function getStoredGoogleToken(env: Env): Promise<{
  access_token: string;
  refresh_token?: string;
} | null> {
  if (!env.YOUTUBE_CACHE) return null;
  const raw = await env.YOUTUBE_CACHE.get('oauth:google:token');
  if (!raw) return null;

  const token = JSON.parse(raw) as {
    access_token: string;
    refresh_token?: string;
    expires_at: number;
  };

  if (Date.now() >= token.expires_at) {
    if (token.refresh_token && env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET) {
      try {
        const refreshed = await refreshGoogleToken(env, token.refresh_token);
        if (refreshed) return refreshed;
      } catch {
        return null;
      }
    }
    return null;
  }

  return { access_token: token.access_token, refresh_token: token.refresh_token };
}

export async function refreshGoogleToken(
  env: Env,
  refreshToken: string,
): Promise<{ access_token: string; refresh_token?: string } | null> {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_OAUTH_CLIENT_ID ?? '',
      client_secret: env.GOOGLE_OAUTH_CLIENT_SECRET ?? '',
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!response.ok) return null;

  const data = await response.json<{
    access_token: string;
    expires_in: number;
    refresh_token?: string;
  }>();

  const token = {
    access_token: data.access_token,
    refresh_token: data.refresh_token ?? refreshToken,
    expires_at: Date.now() + (data.expires_in - 60) * 1000,
  };

  if (env.YOUTUBE_CACHE) {
    ctxWaitUntil(env.YOUTUBE_CACHE.put('oauth:google:token', JSON.stringify(token)));
  }

  return { access_token: token.access_token, refresh_token: token.refresh_token };
}

export function buildGoogleAuthUrl(env: Env, redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    client_id: env.GOOGLE_OAUTH_CLIENT_ID ?? '',
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/youtube.force-ssl',
    state,
    access_type: 'offline',
    prompt: 'consent',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function handleGoogleCallback(
  env: Env,
  code: string,
  redirectUri: string,
): Promise<boolean> {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_OAUTH_CLIENT_ID ?? '',
      client_secret: env.GOOGLE_OAUTH_CLIENT_SECRET ?? '',
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!response.ok) return false;

  const data = await response.json<{
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  }>();

  const token = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in - 60) * 1000,
  };

  if (env.YOUTUBE_CACHE) {
    await env.YOUTUBE_CACHE.put('oauth:google:token', JSON.stringify(token));
  }

  return true;
}
