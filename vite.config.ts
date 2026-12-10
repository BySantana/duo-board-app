/// <reference types="vitest/config" />
import { rmSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

/** O worker do MSW só serve para `npm run dev:mock`; não vai para produção. */
const dropMockWorker = (): Plugin => ({
  name: "duoboard:drop-mock-worker",
  apply: "build",
  closeBundle() {
    rmSync(fileURLToPath(new URL("./dist/mockServiceWorker.js", import.meta.url)), { force: true });
  },
});

/**
 * O site é servido como estático pelo Azure Storage, que não envia headers próprios: a CSP e a
 * política de referrer entram como <meta> no index.html do build. O `connect-src` sai da origem
 * de VITE_API_URL, então trocar a API não exige editar nada aqui.
 * (`frame-ancestors` não funciona em <meta>; ver DEPLOY.md.)
 */
const securityMeta = (env: Record<string, string>): Plugin => ({
  name: "duoboard:security-meta",
  apply: "build",
  transformIndexHtml() {
    const apiUrl = env.VITE_API_URL;
    if (!apiUrl) {
      console.warn("[duoboard] VITE_API_URL vazia: o build sai sem CSP e o app não acha a API.");
      return [];
    }
    const csp = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      // As fotos de perfil exigem token: são baixadas com fetch e exibidas por URL `blob:`.
      "img-src 'self' data: blob:",
      "font-src 'self'",
      `connect-src 'self' ${new URL(apiUrl).origin}`,
      "manifest-src 'self'",
      "worker-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");
    return [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: csp },
        injectTo: "head-prepend",
      },
      {
        tag: "meta",
        attrs: { name: "referrer", content: "strict-origin-when-cross-origin" },
        injectTo: "head-prepend",
      },
    ];
  },
});

export default defineConfig(({ mode }) => ({
  plugins: [
    securityMeta(loadEnv(mode, process.cwd(), "VITE_")),
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    dropMockWorker(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.png", "apple-touch-icon.png"],
      manifest: {
        id: "/",
        name: "DuoBoard",
        short_name: "DuoBoard",
        description: "Tarefas, horas e reuniões da dupla.",
        lang: "pt-BR",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#15171c",
        theme_color: "#15171c",
        // Gerados de branding/icon.png por `scripts/generate-icons.ps1`.
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          {
            src: "maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Só o shell estático. Nada da API vai para o cache.
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // Os PNGs de 512 (~500 kB cada) o navegador baixa ao instalar; não entram no precache.
        globIgnores: ["mockServiceWorker.js", "pwa-512x512.png", "maskable-512x512.png"],
        navigateFallback: "/index.html",
        runtimeCaching: [],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        // Bibliotecas em pacotes próprios: mudam pouco, ficam em cache entre deploys e
        // baixam em paralelo com o código do app.
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[/](react|react-dom|scheduler)[/]/ },
            { name: "tanstack", test: /node_modules[/]@tanstack[/]/ },
            {
              name: "motion",
              test: /node_modules[/](motion|motion-dom|motion-utils|framer-motion)[/]/,
            },
            { name: "zod", test: /node_modules[/]zod[/]/ },
            {
              name: "ui",
              test: /node_modules[/](@radix-ui|@floating-ui|radix-ui|sonner|tailwind-merge|cmdk|date-fns|@date-fns)[/]/,
            },
          ],
        },
      },
    },
  },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { port: 5173, strictPort: true },
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: ["./src/test/setup.ts"],
    env: { VITE_API_URL: "http://api.test/api/v1" },
  },
}));
