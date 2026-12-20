export const AI_USAGE_CHANGED = "bloggenius:ai-usage-changed";

export function notifyAiUsageChanged() {
  window.dispatchEvent(new Event(AI_USAGE_CHANGED));
}
