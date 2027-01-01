import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import packageJson from './package.json' with { type: 'json' };

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const isWebTarget = process.env.VITE_TARGET === 'web';
const host = process.env.TAURI_DEV_HOST;

const platformAlias = isWebTarget
  ? {
      '@platform': path.resolve(rootDir, 'src/platform/web.ts'),
      '@cof2-wasm': path.resolve(rootDir, 'src/platform/wasm-pkg/cof2_wasm.js'),
    }
  : {
      '@platform': path.resolve(rootDir, 'src/platform/tauri.ts'),
    };

/**
 * Autorise `'wasm-unsafe-eval'` uniquement dans la balise meta CSP du build Web WASM,
 * tout en préservant `script-src 'self'` strict sur la cible Desktop Tauri.
 */
const webWasmCspPlugin = {
  name: 'cof2-web-wasm-csp',
  transformIndexHtml(html: string) {
    if (!isWebTarget) return html;
    return html.replace(
      "script-src 'self';",
      "script-src 'self' 'wasm-unsafe-eval';",
    );
  },
};

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), webWasmCspPlugin],
  resolve: {
    alias: platformAlias,
  },
  define: {
    // Injection dynamique de la version depuis package.json accessible partout dans l'application
    __APP_VERSION__: JSON.stringify(packageJson.version),
  },
  base: './',
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: 'ws', host, port: 1421 } : undefined,
    watch: {
      ignored: ['**/src-tauri/**', '**/crates/**', '**/target/**', '**/dist-web/**'],
    },
  },
  build: {
    outDir: isWebTarget ? 'dist-web' : 'dist',
    target: isWebTarget
      ? ['chrome111', 'firefox128', 'safari16.4']
      : process.env.TAURI_ENV_PLATFORM === 'windows'
        ? 'chrome111'
        : 'safari16.4',
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (
            isWebTarget &&
            (id.includes('src/data/compagnon/') ||
              id.includes('src/engine/compendium/packs/compagnon'))
          ) {
            return 'pack-compagnon';
          }
          if (
            isWebTarget &&
            (id.includes('src/data/atlas/') ||
              id.includes('src/engine/compendium/packs/atlas'))
          ) {
            return 'pack-atlas';
          }
          if (
            isWebTarget &&
            (id.includes('src/data/couronne/') ||
              id.includes('src/engine/compendium/packs/couronne'))
          ) {
            return 'pack-couronne';
          }
          if (id.includes('src/data/') && id.includes('/paths/')) {
            return 'data-paths';
          }
          if (id.includes('src/data/')) {
            return 'data-core-rules';
          }
        },
      },
    },
  },
});
