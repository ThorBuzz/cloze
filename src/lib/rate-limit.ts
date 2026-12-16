export function createRateLimiter(limit: number, windowMs = 60 * 60 * 1000, now = () => Date.now()) {
  const requests = new Map<string, number[]>();

  return {
    consume(userId: string) {
      const currentTime = now();
      const active = (requests.get(userId) ?? []).filter((timestamp) => currentTime - timestamp < windowMs);
      if (active.length >= limit) {
        requests.set(userId, active);
        return { allowed: false, retryAfterMs: windowMs - (currentTime - active[0]) };
      }
      active.push(currentTime);
      requests.set(userId, active);
      return { allowed: true, retryAfterMs: 0 };
    },
  };
}

const configuredLimit = Number.parseInt(process.env.GENERATE_LIMIT_PER_HOUR ?? "20", 10);
export const generationRateLimiter = createRateLimiter(
  Number.isInteger(configuredLimit) && configuredLimit > 0 ? configuredLimit : 20,
);