import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, ProgressBar } from "@shopify/polaris";
import { RefreshIcon } from "@shopify/polaris-icons";
import { useI18n } from "../../i18n/I18nContext";
import { AI_USAGE_CHANGED } from "../../utils/aiUsage";

const providers = [
  {
    key: "gemini", label: "Gemini", tone: "primary",
    icon: <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2C12.3 7.4 16.6 11.7 22 12C16.6 12.3 12.3 16.6 12 22C11.7 16.6 7.4 12.3 2 12C7.4 11.7 11.7 7.4 12 2Z" fill="#2563EB" />
    </svg>,
  },
  {
    key: "gpt", label: "GPT", tone: "success",
    icon: <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.07ZM13.26 22.43a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.79.79 0 0 0 .4-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.06v5.58a4.5 4.5 0 0 1-4.5 4.49Zm-9.66-4.13a4.47 4.47 0 0 1-.54-3.01l.14.09 4.78 2.75a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06L9.74 19.95a4.5 4.5 0 0 1-6.14-1.65ZM2.34 7.9a4.49 4.49 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0l-4.83-2.79A4.5 4.5 0 0 1 2.34 7.9Zm16.6 3.86-5.84-3.37 2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.49 4.49 0 0 1-.68 8.1v-5.68a.79.79 0 0 0-.4-.68Zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66ZM8.31 12.86l-2.02-1.16a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08-4.78 2.76a.79.79 0 0 0-.4.68v6.72Zm1.1-2.36 2.6-1.5 2.6 1.5v3l-2.6 1.5-2.6-1.5v-3Z" fill="#10B981" />
    </svg>,
  },
  {
    key: "qwen", label: "Qwen", tone: "highlight",
    icon: <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2L21 7V17L12 22L3 17V7L12 2Z" stroke="#8B5CF6" strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" fill="#8B5CF6" />
    </svg>,
  },
];

export default function TokenUsageMeter() {
  const { t, isVi } = useI18n();
  const [usage, setUsage] = useState(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const pending = useRef(null);

  const refresh = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setRefreshing(true);
    try {
      const res = await fetch("/api/ai/usage", { signal: controller.signal, cache: "no-store" });
      const data = res.ok ? await res.json() : null;
      if (!data?.success || !data.usage) throw new Error("Missing AI usage");
      if (controller.signal.aborted) return;
      setUsage(data.usage);
      setFailed(false);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (!controller.signal.aborted) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let timeout;
    const onUsageChanged = () => {
      clearTimeout(timeout);
      timeout = setTimeout(refresh, 150);
    };
    const onShopChanged = () => {
      clearTimeout(timeout);
      setUsage(null);
      setFailed(false);
      refresh();
    };
    refresh();
    const timer = setInterval(refresh, 30_000);
    window.addEventListener("bloggenius:shop-updated", onShopChanged);
    window.addEventListener(AI_USAGE_CHANGED, onUsageChanged);
    return () => {
      pending.current?.abort();
      clearTimeout(timeout);
      clearInterval(timer);
      window.removeEventListener("bloggenius:shop-updated", onShopChanged);
      window.removeEventListener(AI_USAGE_CHANGED, onUsageChanged);
    };
  }, [refresh]);

  const format = new Intl.NumberFormat(isVi ? "vi-VN" : "en-US").format;
  const hasEstimates = providers.some(({ key }) => usage?.byProvider?.[key]?.estimatedRequests > 0);

  return (
    <div className="usage-meter" aria-busy={refreshing}>
      <div className="usage-top">
        <span className="usage-label">{t("nav.tokenUsage")}</span>
        <button
          type="button"
          className={`usage-refresh-btn ${refreshing ? "is-spinning" : ""}`}
          onClick={refresh}
          disabled={refreshing}
          title={t("nav.refreshUsage")}
          aria-label={t("nav.refreshUsage")}
        >
          <Icon source={RefreshIcon} />
        </button>
      </div>
      {failed && <div role="status" className="usage-error">{t("nav.usageError")}</div>}
      {!usage && !failed && <span className="usage-stat">{t("common.loading")}</span>}
      {usage && (
        <>
          <div className="usage-stat" aria-live="polite" title={hasEstimates ? t("nav.estimatedUsage") : undefined}>
            <strong>{hasEstimates && "≈ "}{format(usage.totalTokens)}</strong>
            <span className="usage-limit"> / {format(usage.limitTokens)}</span>
          </div>
          <div className="usage-polaris-list">
            {providers.map(({ key, label, tone, icon }) => {
              const row = usage.byProvider?.[key];
              const tokens = row?.totalTokens || 0;
              const estimated = row?.estimatedRequests > 0;
              const title = t("nav.providerUsage", {
                provider: label,
                requests: format(row?.requests || 0),
                tokens: format(tokens),
              });
              return (
                <div key={key} className="usage-polaris-row"
                  title={estimated ? `${title}. ${t("nav.estimatedUsage")}` : title}>
                  <div className="usage-row-head">
                    <span className="usage-row-label">{icon}{label}</span>
                    <span className="usage-row-val">{estimated && "≈ "}{format(tokens)}</span>
                  </div>
                  <ProgressBar
                    progress={Math.min(100, Number(((tokens / usage.limitTokens) * 100).toFixed(3)))}
                    size="small"
                    tone={tone}
                    ariaLabel={title}
                  />
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
