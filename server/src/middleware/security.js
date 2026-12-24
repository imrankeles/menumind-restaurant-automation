const cors = require("cors");
const { randomBytes, timingSafeEqual } = require("node:crypto");

function securityHeaders(req, res, next) {
  res.set({
    "Content-Security-Policy": [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https://images.unsplash.com",
      "font-src 'self' data:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  });
  next();
}

const sameOriginCors = cors({
  origin: true,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "X-CSRF-Token"],
});

function restrictOrigin(req, res, next) {
  const origin = req.get("Origin");
  if (!origin) return next();

  const target = `${req.protocol}://${req.get("host")}`;
  if (origin !== target) {
    return res.status(403).json({ message: "Bu kaynaktan API erişimine izin verilmiyor." });
  }
  return sameOriginCors(req, res, next);
}

function csrfToken(req, res) {
  if (!req.session.csrfToken) req.session.csrfToken = randomBytes(32).toString("hex");
  res.set("Cache-Control", "no-store");
  res.json({ csrfToken: req.session.csrfToken });
}

function verifyCsrf(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

  const received = req.get("X-CSRF-Token");
  const expected = req.session.csrfToken;
  if (typeof received === "string" && typeof expected === "string" &&
      /^[a-f0-9]{64}$/.test(received) && /^[a-f0-9]{64}$/.test(expected) &&
      timingSafeEqual(Buffer.from(received, "hex"), Buffer.from(expected, "hex"))) {
    return next();
  }
  return res.status(403).json({ code: "CSRF_INVALID", message: "Güvenlik doğrulaması geçersiz. Tekrar dene." });
}

const windowMs = 15 * 60 * 1000;
const attemptsByIp = new Map();
const attemptsByAccount = new Map();
let lastPrune = 0;

function getBucket(map, key, now) {
  let bucket = map.get(key);
  if (!bucket || bucket.expireAt <= now) {
    bucket = { count: 0, expireAt: now + windowMs };
    map.set(key, bucket);
  }
  return bucket;
}

function tooMany(res, bucket, now) {
  res.set("Retry-After", String(Math.max(1, Math.ceil((bucket.expireAt - now) / 1000))));
  return res.status(429).json({ message: "Çok fazla giriş denemesi yapıldı. Bir süre sonra tekrar dene." });
}

function limitLogin(req, res, next) {
  const now = Date.now();
  if (now - lastPrune > 60 * 1000) {
    for (const map of [attemptsByIp, attemptsByAccount]) {
      for (const [key, bucket] of map) if (bucket.expireAt <= now) map.delete(key);
    }
    lastPrune = now;
  }
  const ip = req.ip;
  const ipBucket = getBucket(attemptsByIp, ip, now);
  if (ipBucket.count >= 30) return tooMany(res, ipBucket, now);
  ipBucket.count++;
  const accountKey = ip + "|" + req.body.email.trim().toLowerCase();
  const accountBucket = getBucket(attemptsByAccount, accountKey, now);
  if (accountBucket.count >= 5) return tooMany(res, accountBucket, now);
  accountBucket.count++;
  req.loginAttemptKey = accountKey;
  next();
}

function clearLoginAttempts(req) {
  attemptsByAccount.delete(req.loginAttemptKey);
}

module.exports = { securityHeaders, restrictOrigin, csrfToken, verifyCsrf, limitLogin, clearLoginAttempts };
