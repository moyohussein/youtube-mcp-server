import { YoutubeMcpServer } from './mcp-server.js';
import { buildGoogleAuthUrl, handleGoogleCallback } from './services/youtube-client.js';
import type { Env } from './types.js';

export { YoutubeMcpServer };

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/health' || url.pathname === '/ready') {
      return new Response(JSON.stringify({ status: 'ok', tools: 18 }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.pathname === '/auth/google') {
      if (!env.GOOGLE_OAUTH_CLIENT_ID || !env.GOOGLE_OAUTH_CLIENT_SECRET) {
        return new Response(
          JSON.stringify({ error: 'Google OAuth is not configured. Set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET secrets.' }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        );
      }
      const redirectUri = `${url.origin}/auth/google/callback`;
      const state = crypto.randomUUID();
      await env.YOUTUBE_CACHE?.put(`oauth:state:${state}`, '1', { expirationTtl: 300 });
      const authUrl = buildGoogleAuthUrl(env, redirectUri, state);
      return Response.redirect(authUrl, 302);
    }

    if (url.pathname === '/auth/google/callback') {
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      const storedState = state ? await env.YOUTUBE_CACHE?.get(`oauth:state:${state}`) : null;

      if (!code || !state || !storedState) {
        return new Response('Invalid OAuth callback: missing or invalid state parameter.', { status: 400 });
      }

      await env.YOUTUBE_CACHE?.delete(`oauth:state:${state}`);
      const redirectUri = `${url.origin}/auth/google/callback`;
      const success = await handleGoogleCallback(env, code, redirectUri);

      if (success) {
        return new Response(
          '<html><body><h1>Google OAuth authorized successfully!</h1><p>You can close this window and return to the MCP client.</p></body></html>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
        );
      }

      return new Response('OAuth authorization failed. Please try again.', { status: 400 });
    }

    if (url.pathname.startsWith('/mcp') || url.pathname.startsWith('/sse')) {
      return YoutubeMcpServer.serve('/mcp', { binding: 'YOUTUBE_MCP' }).fetch(request, env, ctx);
    }

    return new Response(
      JSON.stringify({
        name: 'YouTube MCP Server',
        version: '2.0.0',
        endpoints: {
          mcp: '/mcp — MCP protocol endpoint (Streamable HTTP)',
          health: '/health — Health check',
          auth: '/auth/google — Google OAuth for transcripts',
        },
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  },
};
