// The Canvas controls show Vietnam civil time, independent of the browser's time zone.
export const SCHEDULE_ZONE = "GMT+7";
const OFFSET_MS = 7 * 60 * 60 * 1000;

export function scheduleFields(instant) {
  const local = new Date(new Date(instant).getTime() + OFFSET_MS).toISOString();
  return { visibilityDate: local.slice(0, 10), visibilityTime: local.slice(11, 16) };
}

export function nextSchedule(now = Date.now()) {
  const halfHour = 30 * 60 * 1000;
  return scheduleFields(Math.ceil((now + halfHour) / halfHour) * halfHour);
}

export function scheduleInstant({ visibilityDate, visibilityTime }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(visibilityDate) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(visibilityTime)) return null;
  const instant = Date.parse(visibilityDate + "T" + visibilityTime + ":00+07:00");
  if (!Number.isFinite(instant) || scheduleFields(instant).visibilityDate !== visibilityDate) return null;
  return new Date(instant).toISOString();
}

export function futurePublication(post, now = Date.now()) {
  if (!post?.publishedAt || String(post.status).toLowerCase() === "published") return null;
  const at = new Date(post.publishedAt);
  return at.getTime() > now ? at.toISOString() : null;
}
