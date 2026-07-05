# YouTube MCP Server

Cloudflare Workers MCP server for YouTube interactions.

## Commands

```bash
npm run dev        # wrangler dev --port 8787
npm run deploy     # wrangler deploy
npm run typecheck  # tsc --noEmit
```

## Architecture

- **Entry point**: `src/index.ts` — Worker fetch handler, OAuth routes
- **MCP server**: `src/mcp-server.ts` — `McpAgent` subclass with 18 tool registrations
- **Services**: `src/services/` — YouTube API calls via `fetch()` (no googleapis)
- **Caching**: KV-based with TTL (1h search, 24h details)
- **Transcripts**: Official YouTube Captions API via Google OAuth
- **Input validation**: Zod schemas on every tool

## Key Files

| File | Purpose |
|------|---------|
| `src/index.ts` | Worker entry, OAuth endpoints, MCP routing |
| `src/mcp-server.ts` | `McpAgent` with all 18 tool registrations |
| `src/services/youtube-client.ts` | fetch-based YouTube API client + KV cache + OAuth |
| `src/services/video.ts` | 5 video methods |
| `src/services/transcript.ts` | 3 transcript methods (OAuth required) |
| `src/services/channel.ts` | 6 channel methods + enrichment |
| `src/services/playlist.ts` | 3 playlist methods |
| `src/types.ts` | All TypeScript interfaces |
| `src/utils.ts` | Channel classification, SRT parsing, helpers |

## Environment Variables (Secrets)

- `YOUTUBE_API_KEY` — Required for all YouTube Data API calls
- `GOOGLE_OAUTH_CLIENT_ID` — Required for transcripts
- `GOOGLE_OAUTH_CLIENT_SECRET` — Required for transcripts
- `YOUTUBE_TRANSCRIPT_LANG` — Optional, default transcript language
