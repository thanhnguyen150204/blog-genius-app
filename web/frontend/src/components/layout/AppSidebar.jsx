import { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Icon, Tooltip } from "@shopify/polaris";
import {
  HomeIcon,
  LightbulbIcon,
  ComposeIcon,
  SearchIcon,
  TargetIcon,
  TeamIcon,
  BookOpenIcon,
  SettingsIcon,
  ChatIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExitIcon,
} from "@shopify/polaris-icons";
import TokenUsageMeter from "./TokenUsageMeter";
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

export default function AppSidebar({ isCollapsed, onToggleCollapse }) {
  const { t } = useI18n();
  const location = useLocation();
  const [shop, setShop] = useState(null);

  useEffect(() => {
    let controller;
    const loadShop = async () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const res = await fetch("/api/shop/info", { signal });
        const data = res.ok ? await res.json() : null;
        if (!signal.aborted) setShop(data?.shop || {});
      } catch {
        if (!signal.aborted) setShop({});
      }
    };
    const handleShopUpdated = ({ detail }) => {
      controller?.abort();
      if (detail) setShop(detail);
      else loadShop();
    };
    loadShop();
    window.addEventListener("bloggenius:shop-updated", handleShopUpdated);
    return () => {
      controller?.abort();
      window.removeEventListener("bloggenius:shop-updated", handleShopUpdated);
    };
  }, []);

  const shopInfo = shop
    ? {
        name: shop.name || t("nav.store"),
        domain: shop.primaryDomain?.host || shop.myshopifyDomain || "myshopify.com",
      }
    : { name: t("nav.loadingStore"), domain: t("nav.connecting") };
  const toggleLabel = t(isCollapsed ? "nav.expandSidebar" : "nav.collapseSidebar");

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
        {!isCollapsed && <TokenUsageMeter />}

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
              <Tooltip content={t("nav.logout")}>
                <button
                  type="button"
                  className="footer-icon-btn is-logout"
                  onClick={() => {
                    localStorage.removeItem("bg_auth_token");
                    localStorage.removeItem("bg_user");
                    window.location.href = "/login";
                  }}
                  aria-label={t("nav.logout")}
                >
                  <Icon source={ExitIcon} />
                </button>
              </Tooltip>
            )}
            <Tooltip content={toggleLabel}>
              <button
                type="button"
                className="collapse-btn"
                onClick={onToggleCollapse}
                aria-label={toggleLabel}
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
