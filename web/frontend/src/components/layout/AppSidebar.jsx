import { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Icon, Tooltip, ProgressBar } from "@shopify/polaris";
import {
  HomeIcon,
  LightbulbIcon,
  ComposeIcon,
  SearchIcon,
  TargetIcon,
  TeamIcon,
  BookOpenIcon,
  SettingsIcon,
  CreditCardIcon,
  ChatIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExitIcon,
  RefreshIcon,
} from "@shopify/polaris-icons";
import "./AppSidebar.scss";
import { useI18n } from "../../i18n/I18nContext";

function BrandMonogram() {
  return (
    <div className="brand-monogram">
      <span className="brand-char">B</span>
      <span className="brand-dot"></span>
    </div>
  );
}

const formatTokens = (n = 0) => {
  const num = Number(n) || 0;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
};

export default function AppSidebar({ isCollapsed, onToggleCollapse }) {
  const { t } = useI18n();
  const location = useLocation();
  const [shopInfo, setShopInfo] = useState({
    name: "Loading store...",
    domain: "connecting...",
    loading: true,
  });
  const [tokenUsage, setTokenUsage] = useState({
    totalTokens: 0,
    limitTokens: 1_000_000,
    byProvider: {
      gemini: { totalTokens: 0 },
      gpt: { totalTokens: 0 },
      qwen: { totalTokens: 0 },
    },
  });
  const [refreshingUsage, setRefreshingUsage] = useState(false);

  const fetchTokenUsage = async () => {
    setRefreshingUsage(true);
    try {
      const authToken = localStorage.getItem("bg_auth_token") || "";
      const res = await fetch("/api/ai/usage", {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && data.usage) {
        setTokenUsage(data.usage);
      }
    } catch {
      // ignore
    } finally {
      setRefreshingUsage(false);
    }
  };

  useEffect(() => {
    let active = true;
    const loadShop = async () => {
      try {
        const authToken = localStorage.getItem("bg_auth_token") || "";
        const res = await fetch("/api/shop/info", {
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
        });
        if (!res.ok) throw new Error("Failed to load shop");
        const data = await res.json();
        if (active && data?.shop) {
          setShopInfo({
            name: data.shop.name || "Shopify Store",
            domain:
              data.shop.primaryDomain?.host ||
              data.shop.myshopifyDomain ||
              "myshopify.com",
            loading: false,
          });
          return;
        }
      } catch {
        // fallback cleanly
      }
      if (active) {
        setShopInfo({
          name: "Shopify Store",
          domain: "store.myshopify.com",
          loading: false,
        });
      }
    };
    loadShop();
    const handleShopUpdated = (e) => {
      const shop = e?.detail;
      if (shop) {
        setShopInfo({
          name: shop.name || "Shopify Store",
          domain:
            shop.primaryDomain?.host ||
            shop.myshopifyDomain ||
            "myshopify.com",
          loading: false,
        });
      } else {
        loadShop();
      }
    };
    window.addEventListener("bloggenius:shop-updated", handleShopUpdated);

    fetchTokenUsage();
    const usageTimer = setInterval(fetchTokenUsage, 30_000);

    return () => {
      active = false;
      clearInterval(usageTimer);
      window.removeEventListener("bloggenius:shop-updated", handleShopUpdated);
    };
  }, []);

  const menuSections = [
    {
      title: t("nav.main"),
      items: [
        { label: t("nav.dashboard"), path: "/", icon: HomeIcon },
        { label: t("nav.studio"), path: "/studio", icon: ComposeIcon },
        { label: t("nav.ideas"), path: "/content-ideas", icon: LightbulbIcon, badge: "Radar" },
        { label: t("nav.keywords"), path: "/keywords", icon: SearchIcon },
      ],
    },
    {
      title: t("nav.strategy"),
      items: [
        { label: t("nav.strategyItem"), path: "/strategy", icon: TargetIcon },
        { label: t("nav.authors"), path: "/authors", icon: TeamIcon },
        { label: t("nav.research"), path: "/research", icon: BookOpenIcon },
      ],
    },
    {
      title: t("nav.system"),
      items: [
        { label: t("nav.settings"), path: "/settings", icon: SettingsIcon },
        { label: t("nav.feedback"), path: "/feature-request", icon: ChatIcon },
      ],
    },
  ];

  return (
    <aside className={`bg-sidebar ${isCollapsed ? "is-collapsed" : ""}`}>
      <div className="sidebar-top">
        <NavLink to="/" className="brand-header">
          <BrandMonogram />
          {!isCollapsed && (
            <div className="brand-title-wrap">
              <span className="brand-title">BlogGenius</span>
            </div>
          )}
        </NavLink>
      </div>

      <nav className="sidebar-nav">
        {menuSections.map((section) => (
          <div key={section.title} className="nav-group">
            {!isCollapsed && <div className="nav-group-header">{section.title}</div>}
            {isCollapsed && <div className="nav-group-divider" />}

            <div className="nav-group-items">
              {section.items.map((item) => {
                const isActive =
                  item.path === "/"
                    ? location.pathname === "/"
                    : location.pathname.startsWith(item.path);

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    className={`nav-link ${isActive ? "active" : ""}`}
                    title={isCollapsed ? item.label : undefined}
                  >
                    <span className="nav-icon">
                      <Icon source={item.icon} />
                    </span>
                    {!isCollapsed && <span className="nav-label">{item.label}</span>}
                    {!isCollapsed && item.badge && (
                      <span className="nav-badge-radar">{item.badge}</span>
                    )}
                    {!isCollapsed && item.badgePro && (
                      <span className="nav-badge-pro">{item.badgePro}</span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        {!isCollapsed && (
          <div className="usage-meter">
            <div className="usage-top">
              <span className="usage-label-wrap">
                <span className="usage-label">Token Usage</span>
                <button
                  type="button"
                  className={`usage-refresh-btn ${refreshingUsage ? "is-spinning" : ""}`}
                  onClick={fetchTokenUsage}
                  title="Refresh token usage"
                  aria-label="Refresh token usage"
                >
                  <Icon source={RefreshIcon} />
                </button>
              </span>
              <span className="usage-stat">
                <strong>{formatTokens(tokenUsage.totalTokens)}</strong>
                <span className="usage-limit"> / {formatTokens(tokenUsage.limitTokens)}</span>
              </span>
            </div>

            {(() => {
              const limit = tokenUsage.limitTokens || 1_000_000;
              const gTok = tokenUsage.byProvider?.gemini?.totalTokens || 0;
              const gptTok = tokenUsage.byProvider?.gpt?.totalTokens || 0;
              const qTok = tokenUsage.byProvider?.qwen?.totalTokens || 0;
              const gPct = Math.min(100, (gTok / limit) * 100);
              const gptPct = Math.min(100 - gPct, (gptTok / limit) * 100);
              const qPct = Math.min(100 - gPct - gptPct, (qTok / limit) * 100);
              return (
                <>
                  <div className="usage-polaris-list">
                    <div className="usage-polaris-row" title="Google Gemini tokens">
                      <div className="usage-row-head">
                        <span className="usage-row-label">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M12 2C12.3 7.4 16.6 11.7 22 12C16.6 12.3 12.3 16.6 12 22C11.7 16.6 7.4 12.3 2 12C7.4 11.7 11.7 7.4 12 2Z" fill="#2563EB" />
                          </svg>
                          Gemini
                        </span>
                        <span className="usage-row-val">{formatTokens(gTok)}</span>
                      </div>
                      <ProgressBar progress={gPct} size="small" tone="primary" />
                    </div>

                    <div className="usage-polaris-row" title="OpenAI GPT tokens">
                      <div className="usage-row-head">
                        <span className="usage-row-label">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.07ZM13.26 22.43a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.79.79 0 0 0 .4-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.06v5.58a4.5 4.5 0 0 1-4.5 4.49Zm-9.66-4.13a4.47 4.47 0 0 1-.54-3.01l.14.09 4.78 2.75a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06L9.74 19.95a4.5 4.5 0 0 1-6.14-1.65ZM2.34 7.9a4.49 4.49 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0l-4.83-2.79A4.5 4.5 0 0 1 2.34 7.9Zm16.6 3.86-5.84-3.37 2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.49 4.49 0 0 1-.68 8.1v-5.68a.79.79 0 0 0-.4-.68Zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66ZM8.31 12.86l-2.02-1.16a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08-4.78 2.76a.79.79 0 0 0-.4.68v6.72Zm1.1-2.36 2.6-1.5 2.6 1.5v3l-2.6 1.5-2.6-1.5v-3Z" fill="#10B981" />
                          </svg>
                          GPT
                        </span>
                        <span className="usage-row-val">{formatTokens(gptTok)}</span>
                      </div>
                      <ProgressBar progress={gptPct} size="small" tone="success" />
                    </div>

                    <div className="usage-polaris-row" title="Qwen GGUF / Ollama tokens">
                      <div className="usage-row-head">
                        <span className="usage-row-label">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M12 2L21 7V17L12 22L3 17V7L12 2Z" stroke="#8B5CF6" strokeWidth="2.2" strokeLinejoin="round" />
                            <circle cx="12" cy="12" r="3" fill="#8B5CF6" />
                          </svg>
                          Qwen
                        </span>
                        <span className="usage-row-val">{formatTokens(qTok)}</span>
                      </div>
                      <ProgressBar progress={qPct} size="small" tone="highlight" />
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        <div className="footer-actions">
          {!isCollapsed && (
            <div className="account-preview" title={`${shopInfo.name} (${shopInfo.domain})`}>
              <div className="account-avatar">
                <span>{(shopInfo.name || "S").slice(0, 2).toUpperCase()}</span>
                <span className="account-status-dot" />
              </div>
              <div className="account-meta">
                <span className="account-name">{shopInfo.name}</span>
                <span className="account-role">{shopInfo.domain}</span>
              </div>
            </div>
          )}

          <div className="footer-action-btns">
            {!isCollapsed && (
              <Tooltip content="Sign out">
                <button
                  type="button"
                  className="footer-icon-btn is-logout"
                  onClick={() => {
                    localStorage.removeItem("bg_auth_token");
                    localStorage.removeItem("bg_user");
                    window.location.href = "/login";
                  }}
                  aria-label="Sign out"
                >
                  <Icon source={ExitIcon} />
                </button>
              </Tooltip>
            )}
            <Tooltip content={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}>
              <button
                type="button"
                className="collapse-btn"
                onClick={onToggleCollapse}
                aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                <Icon source={isCollapsed ? ChevronRightIcon : ChevronLeftIcon} />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>
    </aside>
  );
}
