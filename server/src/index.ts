import http from 'node:http';
import { z } from 'zod';
import { getCatalog } from './catalog.js';
import {
  DEFAULT_JUDGE_MODEL,
  DEFAULT_OPPONENT_MODEL,
  UpstreamError,
  generateFreePlayOpening,
  generateFreePlayReply,
  generateStoryReply,
  judgePlayerArgument,
} from './gemini.js';

const PORT = Number(process.env.PORT ?? 3000);
const MAX_BODY_BYTES = 16 * 1024;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQ = 30;
const RATE_LIMIT_MAX_KEYS = 1000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

export function resolveCorsHeaders(
  reqOrigin: string | undefined,
  configured: string = CORS_ORIGIN,
): Record<string, string> {
  const allowed = configured
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (allowed.length === 0 || allowed.includes('*')) {
    return {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
  }
  const matched = reqOrigin && allowed.includes(reqOrigin) ? reqOrigin : allowed[0]!;
  return {
    'Access-Control-Allow-Origin': matched,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  const existing = rateBuckets.get(ip);
  if (!existing || existing.resetAt <= now) {
    if (rateBuckets.size >= RATE_LIMIT_MAX_KEYS) {
      for (const [k, v] of rateBuckets) {
        if (v.resetAt <= now) rateBuckets.delete(k);
      }
      if (rateBuckets.size >= RATE_LIMIT_MAX_KEYS) {
        const firstKey = rateBuckets.keys().next().value;
        if (firstKey !== undefined) rateBuckets.delete(firstKey);
      }
    }
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { ok: true };
  }
  if (existing.count >= RATE_LIMIT_MAX_REQ) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
  }
  existing.count += 1;
  return { ok: true };
}

function getClientIp(req: http.IncomingMessage): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim().length > 0) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.socket.remoteAddress || 'unknown';
}

function sendJson(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...resolveCorsHeaders(req.headers.origin),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

async function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        settled = true;
        reject(new Error('BODY_TOO_LARGE'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const text = Buffer.concat(chunks).toString('utf-8');
        resolve(JSON.parse(text));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', () => {
      if (settled) return;
      settled = true;
      reject(new Error('READ_ERROR'));
    });
  });
}

const StoryContextSchema = z
  .object({
    opponent_id: z.string().trim().min(1).max(40),
    round_number: z.number().int().min(1).max(20),
    total_rounds: z.number().int().min(1).max(20),
    exchange_in_round: z.number().int().min(1).max(10),
    exchanges_per_round: z.number().int().min(1).max(10),
    round_lead: z.enum(['opponent', 'player']),
    round_stance: z.string().trim().min(1).max(160),
    needs_ai_reply: z.boolean(),
  })
  .strict();

const JudgeRequestSchema = z
  .object({
    mode: z.enum(['story', 'freeplay']),
    topic: z.string().trim().min(1).max(200),
    opponent_argument: z.string().trim().min(1).max(1200),
    player_argument: z.string().trim().min(3).max(1200),
    persona_id: z.string().trim().min(1).max(40).optional(),
    story_context: StoryContextSchema.optional(),
    history: z
      .array(
        z
          .object({
            opponent: z.string().max(1200),
            player: z.string().max(1200),
          })
          .strict(),
      )
      .max(24)
      .optional(),
  })
  .strict();

const OpenFreePlaySchema = z
  .object({
    persona_id: z.string().trim().min(1).max(40),
    topic: z.string().trim().min(3).max(200),
  })
  .strict();

export function createServer(): http.Server {
  const catalog = getCatalog();

  return http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0] || '/';

    if (req.method === 'OPTIONS') {
      res.writeHead(204, resolveCorsHeaders(req.headers.origin));
      res.end();
      return;
    }

    if (req.method === 'GET' && (urlPath === '/health' || urlPath === '/api/health')) {
      sendJson(req, res, 200, {
        ok: true,
        judge_model: DEFAULT_JUDGE_MODEL,
        opponent_model: DEFAULT_OPPONENT_MODEL,
        fallacies_count: catalog.fallacies.length,
        has_api_key: Boolean(process.env.GEMINI_API_KEY?.trim()),
      });
      return;
    }

    if (req.method === 'POST' && (urlPath === '/judge' || urlPath === '/api/judge')) {
      const rl = checkRateLimit(getClientIp(req));
      if (!rl.ok) {
        sendJson(
          req,
          res,
          429,
          { error: 'Too many arguments submitted too quickly. Take a breath and retry.' },
          { 'Retry-After': String(rl.retryAfterSec) },
        );
        return;
      }

      let rawBody: unknown;
      try {
        rawBody = await readJsonBody(req);
      } catch (err) {
        const isLarge = err instanceof Error && err.message === 'BODY_TOO_LARGE';
        sendJson(req, res, isLarge ? 413 : 400, {
          error: isLarge ? 'Request body exceeds 16 KB limit.' : 'Request body must be valid JSON.',
        });
        return;
      }

      const parsed = JudgeRequestSchema.safeParse(rawBody);
      if (!parsed.success) {
        sendJson(req, res, 400, {
          error: 'Invalid debate submission.',
          details: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        });
        return;
      }

      const data = parsed.data;
      if (data.mode === 'freeplay') {
        if (!data.persona_id || !catalog.personasById.has(data.persona_id)) {
          sendJson(req, res, 400, { error: 'Free Play requires a valid persona_id.' });
          return;
        }
      }
      if (data.mode === 'story' && data.story_context) {
        if (!catalog.storyOpponentsById.has(data.story_context.opponent_id)) {
          sendJson(req, res, 400, { error: 'Story Mode requires a valid opponent_id.' });
          return;
        }
      }

      try {
        const history = data.history ?? [];
        const judgePromise = judgePlayerArgument({
          topic: data.topic,
          opponentArgument: data.opponent_argument,
          playerArgument: data.player_argument,
          history,
        });

        const replyPromise =
          data.mode === 'freeplay' && data.persona_id
            ? generateFreePlayReply({
                personaId: data.persona_id,
                topic: data.topic,
                history,
                latestOpponent: data.opponent_argument,
                latestPlayer: data.player_argument,
              })
            : data.mode === 'story' && data.story_context?.needs_ai_reply
              ? generateStoryReply({
                  opponentId: data.story_context.opponent_id,
                  roundNumber: data.story_context.round_number,
                  totalRounds: data.story_context.total_rounds,
                  exchangeInRound: data.story_context.exchange_in_round,
                  exchangesPerRound: data.story_context.exchanges_per_round,
                  roundLead: data.story_context.round_lead,
                  roundStance: data.story_context.round_stance,
                  history,
                  latestOpponent: data.opponent_argument,
                  latestPlayer: data.player_argument,
                })
              : Promise.resolve<{ reaction: string; reply: string } | null>(null);

        const [verdict, opponentTurn] = await Promise.all([judgePromise, replyPromise]);
        sendJson(req, res, 200, {
          ...verdict,
          opponent_reply: opponentTurn?.reply ?? null,
          opponent_reaction: opponentTurn?.reaction ?? null,
        });
      } catch (err) {
        if (err instanceof UpstreamError) {
          sendJson(req, res, err.statusCode, { error: err.message });
          return;
        }
        console.error('[server] Unexpected /judge failure:', err instanceof Error ? err.message : 'unknown');
        sendJson(req, res, 500, { error: 'Internal server error while judging argument.' });
      }
      return;
    }

    if (req.method === 'POST' && (urlPath === '/freeplay/open' || urlPath === '/api/freeplay/open')) {
      const rl = checkRateLimit(getClientIp(req));
      if (!rl.ok) {
        sendJson(
          req,
          res,
          429,
          { error: 'Rate limit reached. Please wait a moment.' },
          { 'Retry-After': String(rl.retryAfterSec) },
        );
        return;
      }

      let rawBody: unknown;
      try {
        rawBody = await readJsonBody(req);
      } catch (err) {
        const isLarge = err instanceof Error && err.message === 'BODY_TOO_LARGE';
        sendJson(req, res, isLarge ? 413 : 400, {
          error: isLarge ? 'Request body exceeds 16 KB limit.' : 'Request body must be valid JSON.',
        });
        return;
      }

      const parsed = OpenFreePlaySchema.safeParse(rawBody);
      if (!parsed.success || !catalog.personasById.has(parsed.data.persona_id)) {
        sendJson(req, res, 400, { error: 'Valid persona_id and topic (3-200 chars) are required.' });
        return;
      }

      try {
        const opening = await generateFreePlayOpening({
          personaId: parsed.data.persona_id,
          topic: parsed.data.topic,
        });
        sendJson(req, res, 200, opening);
      } catch (err) {
        if (err instanceof UpstreamError) {
          sendJson(req, res, err.statusCode, { error: err.message });
          return;
        }
        sendJson(req, res, 500, { error: 'Failed to generate Free Play opening argument.' });
      }
      return;
    }

    sendJson(req, res, 404, { error: 'Not found' });
  });
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (isMain) {
  const server = createServer();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[fallacy-arena-server] listening on :${PORT} (judge=${DEFAULT_JUDGE_MODEL}, opponent=${DEFAULT_OPPONENT_MODEL})`,
    );
  });
}
