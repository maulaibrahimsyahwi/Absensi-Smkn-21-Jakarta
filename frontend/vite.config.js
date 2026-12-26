import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import basicSsl from "@vitejs/plugin-basic-ssl";

const disableSsl = process.env.VITE_NO_SSL === "1";
const apiProxyTarget =
  process.env.VITE_API_PROXY_TARGET || "http://127.0.0.1:5000";

// https://vite.dev/config/
export default defineConfig({
  plugins: [tailwindcss(), react(), ...(disableSsl ? [] : [basicSsl()])],
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": {
        target: apiProxyTarget,
        changeOrigin: true,
      },
      "/static": {
        target: apiProxyTarget,
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": {
        target: apiProxyTarget,
        changeOrigin: true,
      },
      "/static": {
        target: apiProxyTarget,
        changeOrigin: true,
      },
    },
  },
  build: {
    target: "es2020",
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (
              id.includes("react-dom") ||
              id.includes("react-router") ||
              id.match(/\/react\//)
            ) {
              return "vendor-react";
            }
            if (id.includes("lucide-react")) {
              return "vendor-ui";
            }
            if (id.includes("axios")) {
              return "vendor-utils";
            }
            if (id.includes("xlsx")) {
              return "vendor-xlsx";
            }
          }
        },
      },
    },
  },
});
