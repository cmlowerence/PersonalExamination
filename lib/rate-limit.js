// Secondary warm-instance throttle; the deployment handles distributed rate limiting.
export function makeLimiter() {
  const buckets = new Map();
  return (key, now = Date.now()) => {
    for (const [id,bucket] of buckets) {
      if (bucket.until <= now) buckets.delete(id);
    }
    if (buckets.size >= 2000 && !buckets.has(key)) return false;
    const bucket = buckets.get(key) || {count:0, until:now + 60_000};
    if (bucket.count >= 5) return false;
    bucket.count++;
    buckets.set(key,bucket);
    return true;
  };
}
