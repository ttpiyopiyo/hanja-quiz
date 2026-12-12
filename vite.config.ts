
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const base = "/";

export default defineConfig({
  base,
  plugins: [
    VitePWA({
      strategies: "generateSW",
      // 学習中に強制再読み込みしない
      registerType: "prompt",

      manifest: {
        name: "韓国語漢字語クイズ",
        short_name: "漢字語クイズ",
        description: "韓国語の漢字語を学習するアプリ",
        lang: "ja",
        start_url: base,
        scope: base,
        display: "standalone",
        theme_color: "#2563eb",
        background_color: "#f3f5f8",
        icons: [
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png"
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png"
          }
        ]
      },

      workbox: {
        // 語彙CSVもオフライン用に保存する
        globPatterns: [
          "**/*.{js,css,html}",
          "topik3_hanja_all.csv"
        ],
        cleanupOutdatedCaches: true
      }
    })
  ]
});
