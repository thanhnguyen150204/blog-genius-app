import { useState, useEffect } from "react";
import { I18nProvider } from "../../i18n/I18nContext";
import AppSidebar from "./AppSidebar";
import NavigationMenuShopify from "../../NavigationMenuShopify";
import "./AppSidebar.scss";
import { useLocation, Navigate } from "react-router-dom";
/**
 * Detects whether the application is running embedded inside Shopify Admin iframe
 * or as a standalone web application.
 */
export function isEmbeddedInShopify() {
  if (typeof window === "undefined") return false;

  const searchParams = new URLSearchParams(window.location.search);
  // Manual override parameters for testing & development
  if (searchParams.get("standalone") === "true") return false;
  if (
    searchParams.get("embedded") === "1" ||
    searchParams.get("host") ||
    searchParams.get("shop")
  ) {
    return true;
  }

  try {
    if (window.sessionStorage.getItem("app-bridge-config")) return true;
  } catch (e) {}

  try {
    if (/admin\.shopify\.com|\.myshopify\.com/i.test(document.referrer || "")) {
      return true;
    }
  } catch (e) {}

  try {
    return window.top !== window.self && Boolean(window.shopify?.environment?.embedded);
  } catch (e) {
    // Cross-origin iframe — treat as Shopify embedded only if App Bridge initialized
    return Boolean(window.shopify?.environment?.embedded);
  }
}

export default function AppLayout({ children }) {
  const location = useLocation();
  const [isEmbedded, setIsEmbedded] = useState(() => isEmbeddedInShopify());
  const [isCollapsed, setIsCollapsed] = useState(() => {
    // Remember user collapse preference from localStorage
    return localStorage.getItem("bg_sidebar_collapsed") === "true";
  });

  useEffect(() => {
    const handleCheck = () => {
      setIsEmbedded(isEmbeddedInShopify());
    };
    window.addEventListener("popstate", handleCheck);
    return () => window.removeEventListener("popstate", handleCheck);
  }, []);

  const handleToggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("bg_sidebar_collapsed", String(next));
      return next;
    });
  };

  if (location.pathname === "/login") {
    return children;
  }
  if (isEmbedded) {
    return (
      <I18nProvider embedded>
        <NavigationMenuShopify />
        {children}
      </I18nProvider>
    );
  }
  const isAuthenticated = Boolean(localStorage.getItem("bg_auth_token"));
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return (
    <I18nProvider>
      <div className="bg-app-shell">
        <AppSidebar
          isCollapsed={isCollapsed}
          onToggleCollapse={handleToggleCollapse}
        />
        <main className={`bg-main-content ${isCollapsed ? "sidebar-collapsed" : ""}`}>
          {children}
        </main>
      </div>
    </I18nProvider>
  );
}
