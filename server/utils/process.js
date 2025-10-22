// server-safe global process utilities: retry, queue, logger, express wrapper

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function calcBackoff(attempt, base, max, jitter) {
  const exp = Math.min(max, base * Math.pow(2, attempt - 1));
  if (!jitter) return exp;
  const rand = Math.random() * exp * 0.2; // +/-20%
  return Math.max(0, exp - rand);
}

async function handleWithRetry(fn, opts = {}) {
  const {
    retries = 3,
    baseDelayMs = 1000,
    maxDelayMs = 8000,
    jitter = true,
    timeoutMs = 30000,
    shouldRetry = (err) => {
      const m = String((err && err.message) || err || '').toLowerCase();
      return (
        m.includes('timeout') || m.includes('rate limit') || m.includes('429') || m.includes('500') || m.includes('network')
      );
    },
    onRetry,
  } = opts;

  for (let attempt = 1; attempt <= retries; attempt++) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort('timeout'), timeoutMs) : null;
    try {
      const data = await fn(controller ? controller.signal : undefined);
      if (timer) clearTimeout(timer);
      return { ok: true, data };
    } catch (error) {
      if (timer) clearTimeout(timer);
      const isLast = attempt === retries;
      const willRetry = !isLast && shouldRetry(error);
      const delayMs = calcBackoff(attempt, baseDelayMs, maxDelayMs, jitter);
      try { console.error(`[retry] attempt ${attempt} failed`, { error: String(error), willRetry, delayMs }); } catch {}
      if (!willRetry) return { ok: false, error: String((error && error.message) || error || 'unknown error') };
      if (onRetry) try { onRetry({ attempt, error, delayMs }); } catch {}
      await sleep(delayMs);
    }
  }
  return { ok: false, error: 'exhausted retries' };
}

async function processQueue(tasks, opts) {
  const out = [];
  for (const t of tasks) {
    const r = await handleWithRetry(t, opts);
    if (!r.ok) return { ok: false, error: r.error };
    out.push(r.data);
  }
  return { ok: true, data: out };
}

let serverInsert = null;
let serverNotify = null;

function configureLogger(options) {
  serverInsert = options.insert;
  serverNotify = options.notifyCritical || null;
}

const logger = {
  async error(message, meta, ctx) {
    try { console.error(`[error] ${message}`, meta || {}); } catch {}
    try { if (serverInsert) await serverInsert({ level: 'error', message, context: meta || null, userId: (ctx && ctx.userId) || null, route: (ctx && ctx.route) || null, timestamp: new Date().toISOString() }); } catch {}
    try { if (meta && meta.critical === true && serverNotify) await serverNotify({ message, context: meta || null, userId: (ctx && ctx.userId) || null, route: (ctx && ctx.route) || null }); } catch {}
  },
  async info(message, meta, ctx) {
    try { console.log(`[info] ${message}`, meta || {}); } catch {}
    try { if (serverInsert) await serverInsert({ level: 'info', message, context: meta || null, userId: (ctx && ctx.userId) || null, route: (ctx && ctx.route) || null, timestamp: new Date().toISOString() }); } catch {}
  },
  async warn(message, meta, ctx) {
    try { console.warn(`[warn] ${message}`, meta || {}); } catch {}
    try { if (serverInsert) await serverInsert({ level: 'info', message: `[warn] ${message}`, context: meta || null, userId: (ctx && ctx.userId) || null, route: (ctx && ctx.route) || null, timestamp: new Date().toISOString() }); } catch {}
  },
};

function wrapExpress(handler) {
  return async (req, res) => {
    const userId = req && req.user && req.user.id;
    try {
      await handler(req, res);
    } catch (e) {
      try { await logger.error('route error', { error: String((e && e.message) || e) }, { userId, route: req && req.path }); } catch {}
      res.status(500).json({ ok: false, error: 'Server error' });
    }
  };
}

export { handleWithRetry, processQueue, configureLogger, logger, wrapExpress };
