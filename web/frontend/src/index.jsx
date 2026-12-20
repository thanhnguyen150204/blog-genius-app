import { createRoot } from "react-dom/client";
import App from "./App";
import { isEmbeddedInShopify } from "./components/layout/AppLayout";
import { notifyAiUsageChanged } from "./utils/aiUsage";
import "./App.css";

if (typeof window !== "undefined" && typeof window.fetch === "function" && !window.__bgFetchPatched) {
  window.__bgFetchPatched = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    try {
      if (!isEmbeddedInShopify()) {
        const urlStr =
          typeof input === "string"
            ? input
            : input instanceof Request
            ? input.url
            : String(input || "");
        const isApiCall =
          urlStr.startsWith("/api/") ||
          urlStr.startsWith(`${window.location.origin}/api/`);
        const isAuthPublicCall =
          urlStr.includes("/api/auth/login") ||
          urlStr.includes("/api/auth/register");

        if (isApiCall && !isAuthPublicCall) {
          const authToken = localStorage.getItem("bg_auth_token");
          if (authToken) {
            const headers = new Headers(
              init?.headers || (input instanceof Request ? input.headers : undefined)
            );
            if (!headers.has("Authorization")) {
              headers.set("Authorization", `Bearer ${authToken}`);
            }
            init = { ...init, headers };
          }
          const method = init.method || (input instanceof Request ? input.method : "GET");
          const path = new URL(urlStr, window.location.origin).pathname;
          if (method.toUpperCase() === "POST" && path.startsWith("/api/ai/") && path !== "/api/ai/validate-key") {
            return nativeFetch(input, init).then((response) => {
              if (!response.headers.get("content-type")?.includes("application/x-ndjson")) {
                notifyAiUsageChanged();
              }
              return response;
            });
          }
        }
      }
    } catch {
      // Fall through to native fetch on any unexpected URL/header error
    }
    return nativeFetch(input, init);
  };
}

// Fallback for standalone/local dev preview if window.shopify isn't initialized yet
if (typeof window !== "undefined" && !window.shopify) {
  window.shopify = {
    toast: {
      show: (message, options) => {
        console.log("[Shopify Toast]:", message, options);
      },
    },
    id: "8ac4d7551bb977744fc4fbb95a8c0c1e",
  };
}

createRoot(document.getElementById("root")).render(<App />);
