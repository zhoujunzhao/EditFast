// @ts-ignore
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import path from "path";
import process from "node:process";
import tailwindcss from '@tailwindcss/vite'

const host = process.env.TAURI_DEV_HOST;

export default defineConfig(({ command }) => {
  const isBuild = command === "build";

  return {
    plugins: [vue(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
      },
      dedupe: [
        "@codemirror/state",
        "@codemirror/view",
        "@codemirror/language",
        "@codemirror/commands",
        "@codemirror/search",
        "@codemirror/merge",
        "codemirror"
      ],
    },
    optimizeDeps: {
      include: [
        "codemirror",
        "@codemirror/state",
        "@codemirror/view",
        "@codemirror/language",
        "@codemirror/commands",
        "@codemirror/search",
        "@codemirror/merge",
        "@codemirror/theme-one-dark",
        "@codemirror/lang-html",
        "@codemirror/lang-javascript",
        "@codemirror/lang-java",
        "@codemirror/lang-python",
        "@codemirror/lang-sql",
        "@codemirror/lang-rust",
        "@codemirror/lang-cpp",
        "@codemirror/lang-go",
        "@codemirror/lang-json",
        "@codemirror/lang-markdown",
        "@codemirror/lang-xml",
        "@codemirror/lang-yaml",
        "@codemirror/legacy-modes/mode/properties",
        "marked",
        "js-beautify",
        "sql-formatter"
      ]
    },
    build: {
      chunkSizeWarningLimit: 2000,
      sourcemap: !isBuild,
      rolldownOptions: isBuild
        ? {
          output: {
            minify: {
              compress: {
                dropConsole: true,
                dropDebugger: true,
              },
            },
          },
        }
        : undefined,
    },
    clearScreen: false,
    server: {
      port: 1420,
      strictPort: true,
      host: host || false,
      hmr: host
        ? {
          protocol: "ws",
          host,
          port: 1421,
        }
        : undefined,
      watch: {
        ignored: ["**/src-tauri/**"],
      },
    },
  };
});
