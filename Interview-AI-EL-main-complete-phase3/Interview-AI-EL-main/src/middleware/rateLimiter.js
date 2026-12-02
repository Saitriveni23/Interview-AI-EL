// Simple in-memory rate limiter — no Redis required.
// Each limiter keeps its OWN per-IP counters. (Previously every limiter shared a single
// counter map, so ordinary page requests used up the AI endpoints' budget and the AI
// features started answering "Rate limit exceeded" after only a handful of calls.)

/**
 * Build a rate-limiter middleware.
 * @param {number} maxRequests  Max allowed requests per window.
 * @param {number} windowMs     Window size in milliseconds.
 */
function createLimiter(maxRequests, windowMs) {
  const hits = new Map(); // ip → { count, resetAt }

  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();

    // Opportunistic cleanup so the map cannot grow without bound.
    if (hits.size > 5000) {
      for (const [key, value] of hits) if (now > value.resetAt) hits.delete(key);
    }

    let entry = hits.get(ip);
    if (!entry || now > entry.resetAt) {
      entry = { count: 1, resetAt: now + windowMs };
      hits.set(ip, entry);
      return next();
    }

    entry.count += 1;
    if (entry.count > maxRequests) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        success: false,
        error: `Rate limit exceeded. Please wait ${retryAfter} second${retryAfter !== 1 ? 's' : ''}.`
      });
    }

    return next();
  };
}

// 300 requests per minute — general API endpoints (a normal session makes dozens)
export const generalLimiter = createLimiter(300, 60 * 1000);

// 30 requests per minute — AI endpoints (one request per answer being scored)
export const aiLimiter = createLimiter(30, 60 * 1000);

// 20 attempts per 15 minutes — sign-in / sign-up (slows down password guessing)
export const authLimiter = createLimiter(20, 15 * 60 * 1000);
