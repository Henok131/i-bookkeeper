type RetryOptions = {
  retries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitter?: boolean;
  timeoutMs?: number; // per attempt
  shouldRetry?: (err: any) => boolean;
  onRetry?: (ctx: { attempt: number; error: any; delayMs: number }) => void;
};

export type ProcessResult<T> = { ok: true; data: T } | { ok: false; error: string };

type LogPayload = { level: 'info' | 'error'; message: string; context?: any; userId?: string | null; route?: string | null; timestamp?: string };
type NotifyPayload = { message: string; context?: any; userId?: string | null; route?: string | null };

let serverInsert: null | ((payload: LogPayload) => Promise<void>) = null;
let serverNotify: null | ((payload: NotifyPayload) => Promise<void>) = null;

export function configureLogger(options: { insert: (payload: LogPayload) => Promise<void>; notifyCritical?: (payload: NotifyPayload) => Promise<void> }) {
  serverInsert = options.insert;
  serverNotify = options.notifyCritical || null;
}

export const logger = {
  error: async (message: string, meta?: Record<string, any>, ctx?: { userId?: string | null; route?: string | null }) => {
    try { console.error(`[error] ${message}`, meta || {}); } catch {}
    try { if (serverInsert) await serverInsert({ level: 'error', message, context: meta || null, userId: ctx?.userId ?? null, route: ctx?.route ?? null, timestamp: new Date().toISOString() }); } catch {}
    try {
      if ((meta as any)?.critical === true && serverNotify) {
        await serverNotify({ message, context: meta || null, userId: ctx?.userId ?? null, route: ctx?.route ?? null });
      }
    } catch {}
  },
  info: async (message: string, meta?: Record<string, any>, ctx?: { userId?: string | null; route?: string | null }) => {
    try { console.log(`[info] ${message}`, meta || {}); } catch {}
    try { if (serverInsert) await serverInsert({ level: 'info', message, context: meta || null, userId: ctx?.userId ?? null, route: ctx?.route ?? null, timestamp: new Date().toISOString() }); } catch {}
  },
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function calcBackoff(attempt: number, base: number, max: number, jitter: boolean) {
  const exp = Math.min(max, base * Math.pow(2, attempt - 1));
  if (!jitter) return exp;
  const rand = Math.random() * exp * 0.2; // +/-20%
  return Math.max(0, exp - rand);
}

export async function handleWithRetry<T>(
  fn: (signal?: AbortSignal) => Promise<T>,
  opts: RetryOptions = {}
): Promise<ProcessResult<T>> {
  const {
    retries = 3,
    baseDelayMs = 1000,
    maxDelayMs = 8000,
    jitter = true,
    timeoutMs = 30000,
    shouldRetry = (err) => {
      const m = String(err?.message || err || "").toLowerCase();
      return (
        m.includes("timeout") ||
        m.includes("rate limit") ||
        m.includes("429") ||
        m.includes("500") ||
        m.includes("network")
      );
    },
    onRetry,
  } = opts;

  for (let attempt = 1; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort("timeout"), timeoutMs);
    try {
      const data = await fn(controller.signal);
      clearTimeout(timer);
      return { ok: true, data };
    } catch (error: any) {
      clearTimeout(timer);
      const isLast = attempt === retries;
      const willRetry = !isLast && shouldRetry(error);
      const delayMs = calcBackoff(attempt, baseDelayMs, maxDelayMs, jitter);
      logger.error(`attempt ${attempt} failed`, { error: String(error), willRetry, delayMs });
      if (!willRetry) return { ok: false, error: String(error?.message || error || 'unknown error') };
      onRetry?.({ attempt, error, delayMs });
      await sleep(delayMs);
    }
  }
  return { ok: false, error: 'exhausted retries' };
}

export async function processQueue<T>(
  tasks: (() => Promise<T>)[],
  opts?: RetryOptions
): Promise<ProcessResult<T[]>> {
  const results: T[] = [];
  for (const task of tasks) {
    const r = await handleWithRetry(task, opts);
    if (!r.ok) return { ok: false, error: r.error };
    results.push(r.data);
  }
  return { ok: true, data: results };
}

export function wrapExpress(handler: (req: any, res: any) => Promise<any>) {
  return async (req: any, res: any) => {
    const userId = req?.user?.id || null;
    try {
      await handler(req, res);
    } catch (e: any) {
      logger.error('route error', { userId, path: req?.path, error: String(e?.message || e) });
      res.status(500).json({ ok: false, error: 'Server error' });
    }
  };
}
