import {
  FreePlayOpenResponseSchema,
  JudgeApiResponseSchema,
  type FreePlayOpenResponse,
  type JudgeApiResponse,
} from './schemas';

const REQUEST_TIMEOUT_MS = 25_000;
const RAW_API_BASE = import.meta.env.VITE_API_URL?.trim() || '/api';
const API_BASE = RAW_API_BASE.replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly aborted = false,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function extractErrorMessage(raw: unknown, fallback: string): string {
  if (typeof raw === 'object' && raw !== null && 'error' in raw) {
    const val = (raw as { error?: unknown }).error;
    if (typeof val === 'string' && val.trim().length > 0) {
      return val;
    }
  }
  return fallback;
}

function createTimedSignal(userSignal?: AbortSignal): {
  signal: AbortSignal;
  cleanup: () => void;
  wasTimedOut: () => boolean;
} {
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  const onUserAbort = () => controller.abort();
  if (userSignal) {
    if (userSignal.aborted) {
      controller.abort();
    } else {
      userSignal.addEventListener('abort', onUserAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    wasTimedOut: () => timedOut,
    cleanup: () => {
      window.clearTimeout(timer);
      userSignal?.removeEventListener('abort', onUserAbort);
    },
  };
}

export interface StoryJudgeContext {
  opponent_id: string;
  round_number: number;
  total_rounds: number;
  exchange_in_round: number;
  exchanges_per_round: number;
  round_lead: 'opponent' | 'player';
  round_stance: string;
  needs_ai_reply: boolean;
}

export async function submitArgumentToJudge(
  params: {
    mode: 'story' | 'freeplay';
    topic: string;
    opponentArgument: string;
    playerArgument: string;
    personaId?: string;
    storyContext?: StoryJudgeContext;
    history?: Array<{ opponent: string; player: string }>;
  },
  userSignal?: AbortSignal,
): Promise<JudgeApiResponse> {
  const timed = createTimedSignal(userSignal);
  try {
    const res = await fetch(`${API_BASE}/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: params.mode,
        topic: params.topic,
        opponent_argument: params.opponentArgument,
        player_argument: params.playerArgument,
        ...(params.personaId ? { persona_id: params.personaId } : {}),
        ...(params.storyContext ? { story_context: params.storyContext } : {}),
        ...(params.history && params.history.length > 0 ? { history: params.history } : {}),
      }),
      signal: timed.signal,
    });

    const text = await res.text();
    let parsedJson: unknown = null;
    try {
      parsedJson = JSON.parse(text);
    } catch {
      parsedJson = null;
    }

    if (!res.ok) {
      throw new ApiError(
        res.status,
        extractErrorMessage(parsedJson, `Judge server returned HTTP ${res.status}.`),
      );
    }

    const validated = JudgeApiResponseSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new ApiError(502, 'Received an unexpected verdict shape from the judge server.');
    }
    return validated.data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (timed.wasTimedOut()) {
        throw new ApiError(504, 'The Judge timed out after 25 seconds. Your draft is safe—try again.');
      }
      throw new ApiError(0, 'Submission cancelled. Your draft is still here.', true);
    }
    throw new ApiError(0, 'Network error contacting the Fallacy Judge. Check connection and retry.');
  } finally {
    timed.cleanup();
  }
}

export async function openCustomFreePlayTopic(
  params: { personaId: string; topic: string },
  userSignal?: AbortSignal,
): Promise<FreePlayOpenResponse> {
  const timed = createTimedSignal(userSignal);
  try {
    const res = await fetch(`${API_BASE}/freeplay/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        persona_id: params.personaId,
        topic: params.topic,
      }),
      signal: timed.signal,
    });

    const text = await res.text();
    let parsedJson: unknown = null;
    try {
      parsedJson = JSON.parse(text);
    } catch {
      parsedJson = null;
    }

    if (!res.ok) {
      throw new ApiError(
        res.status,
        extractErrorMessage(parsedJson, `Could not open Free Play debate (HTTP ${res.status}).`),
      );
    }

    const validated = FreePlayOpenResponseSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new ApiError(502, 'Unexpected response format when generating opening argument.');
    }
    return validated.data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        timed.wasTimedOut() ? 504 : 0,
        timed.wasTimedOut()
          ? 'Timed out waiting for the AI debater to prepare an opening statement.'
          : 'Cancelled opening generation.',
        !timed.wasTimedOut(),
      );
    }
    throw new ApiError(0, 'Network error generating Free Play opening statement.');
  } finally {
    timed.cleanup();
  }
}
