// observability.js
// Log JSON terstruktur, request ID, dan access log untuk product-service (tanpa library tambahan).
const { AsyncLocalStorage } = require('node:async_hooks');
const { randomUUID } = require('node:crypto');

const storage = new AsyncLocalStorage();
const VALID_ID = /^[A-Za-z0-9._-]{8,64}$/;
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const SECRET_FIELD = /authorization|password|secret|token|cookie|api[-_]?key/i;

const plain = (value) =>
  value instanceof Error ? { name: value.name, message: value.message, code: value.code } : value;

function sanitize(fields) {
  const result = {};
  for (const [key, value] of Object.entries(fields)) {
    result[key] = SECRET_FIELD.test(key) ? '[disembunyikan]' : plain(value);
  }
  return result;
}

function getContext() {
  return storage.getStore() ?? {};
}

function createLogger(base = {}) {
  const levelName = (process.env.LOG_LEVEL ?? 'info').toLowerCase();
  const threshold = LEVELS[levelName] ?? LEVELS.info;

  function emit(name, msg, fields = {}) {
    if (LEVELS[name] < threshold) return;
    process.stdout.write(
      JSON.stringify({
        time: new Date().toISOString(),
        level: name,
        msg,
        ...base,
        ...getContext(),
        ...sanitize(fields),
      }) + '\n'
    );
  }

  return {
    debug: (msg, fields) => emit('debug', msg, fields),
    info: (msg, fields) => emit('info', msg, fields),
    warn: (msg, fields) => emit('warn', msg, fields),
    error: (msg, fields) => emit('error', msg, fields),
  };
}

const log = createLogger({ service: 'product-service' });

function requestContext(req, res, next) {
  const incoming = req.get('x-request-id');
  req.id = VALID_ID.test(incoming ?? '') ? incoming : randomUUID();
  res.set('X-Request-Id', req.id);
  storage.run({ requestId: req.id }, next);
}

function accessLog(req, res, next) {
  const started = performance.now();
  const path = req.originalUrl.split('?')[0];

  res.on('close', () => {
    const aborted = !res.writableFinished;
    const status = aborted ? 499 : res.statusCode;
    const ms = Math.round(performance.now() - started);
    const level = path === '/health' ? 'debug' : status >= 500 ? 'error' : 'info';

    log[level]('request selesai', {
      requestId: req.id,
      method: req.method,
      path,
      status,
      ms,
    });
  });

  next();
}

module.exports = { log, getContext, requestContext, accessLog };
