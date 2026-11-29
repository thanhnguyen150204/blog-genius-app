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
  CreditCardIcon,
  ChatIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExitIcon,
} from "@shopify/polaris-icons";
import "./AppSidebar.scss";

function BrandMonogram() {
  return (
    <div className="brand-monogram">
      <span className="brand-char">B</span>
      <span className="brand-dot"></span>
    </div>
  );
}

export default function AppSidebar({ isCollapsed, onToggleCollapse }) {
  const location = useLocation();
  const [shopInfo, setShopInfo] = useState({
    name: "Loading store...",
    domain: "connecting...",
    loading: true,
  });

  useEffect(() => {
    let active = true;
    const loadShop = async () => {
      try {
        const res = await fetch("/api/shop/info");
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
    return () => {
      active = false;
    };
  }, []);

  const menuSections = [
    {
      title: "Main",
      items: [
        { label: "Dashboard", path: "/", icon: HomeIcon },
        { label: "Ideas", path: "/content-ideas", icon: LightbulbIcon, badge: "Radar" },
        { label: "Studio", path: "/studio", icon: ComposeIcon },
        { label: "Keywords", path: "/keywords", icon: SearchIcon },
      ],
    },
    {
      title: "Strategy",
      items: [
        { label: "Strategy", path: "/strategy", icon: TargetIcon },
        { label: "Authors", path: "/authors", icon: TeamIcon },
        { label: "Research", path: "/research", icon: BookOpenIcon },
      ],
    },
    {
      title: "System",
      items: [
        { label: "Settings", path: "/settings", icon: SettingsIcon },
        { label: "Pricing", path: "/pricing", icon: CreditCardIcon, badgePro: "Pro" },
        { label: "Feedback", path: "/feature-request", icon: ChatIcon },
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
              <span className="brand-version">v1.2</span>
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
              <span className="usage-label">Monthly Usage</span>
              <span className="usage-stat">
                <strong>250</strong> / 300
              </span>
            </div>
            <div className="usage-track">
              <div className="usage-bar" style={{ width: "83.3%" }} />
            </div>
            <div className="usage-sub">
              <span className="usage-plan-pill">Pro Plan</span>
              <NavLink to="/pricing" className="usage-link">
                Manage →
              </NavLink>
            </div>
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
