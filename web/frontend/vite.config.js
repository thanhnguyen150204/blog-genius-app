import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const backendPort = process.env.BACKEND_PORT || "3001";
const proxyTarget = `http://127.0.0.1:${backendPort}`;

const hostFromEnv = process.env.HOST
  ? process.env.HOST.replace(/^https?:\/\//, "").split(":")[0]
  : null;

export default defineConfig({
  root: "./",
  plugins: [
    react(),
    {
      name: "html-transform",
      transformIndexHtml(html) {
        return html.replace(
          /%SHOPIFY_API_KEY%/g,
          process.env.SHOPIFY_API_KEY || "8ac4d7551bb977744fc4fbb95a8c0c1e"
        );
      },
    },
  ],
  define: {
    "process.env.SHOPIFY_API_KEY": JSON.stringify(
      process.env.SHOPIFY_API_KEY || "8ac4d7551bb977744fc4fbb95a8c0c1e"
    ),
  },
  server: {
    host: "localhost",
    port: parseInt(process.env.FRONTEND_PORT) || 8002,
    allowedHosts: [
      ".trycloudflare.com",
      ".ngrok-free.dev",
      ".ngrok-free.app",
      ".ngrok.io",
      "localhost",
      "127.0.0.1",
      ...(hostFromEnv ? [hostFromEnv] : []),
    ],
    // Derive HMR host/protocol from browser URL at runtime to avoid reload loops on port 64999 or tunnel mismatch
    hmr: process.env.DISABLE_HMR === "true" ? false : true,
    proxy: {
      "^/api(/|(\\?.*)?$)": {
        target: proxyTarget,
        changeOrigin: false,
        secure: false,
        timeout: 300000,
        proxyTimeout: 300000,
        ws: false,
      },
      "^/preview(/|(\\?.*)?$)": {
        target: proxyTarget,
        changeOrigin: false,
        secure: false,
        ws: false,
      },
    },
  },
});
