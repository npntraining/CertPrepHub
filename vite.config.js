import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPublicCatalogIndex } from './scripts/sync-public-catalog.js';

function syncCertificationsCatalogPlugin() {
  const isCertJson = (filePath) => {
    const normalized = String(filePath || '').replaceAll('\\', '/');
    return (
      /\/public\/certifications\/.+\.json$/i.test(normalized) &&
      !/\/public\/certifications\/index\.json$/i.test(normalized)
    );
  };

  return {
    name: 'sync-certifications-catalog',
    configureServer(server) {
      const handleCatalogChange = (filePath) => {
        if (!isCertJson(filePath)) return;
        try {
          buildPublicCatalogIndex(__dirname);
          server.ws.send({ type: 'full-reload' });
        } catch (err) {
          server.config.logger.error(`[sync-catalog] ${err.message}`);
        }
      };

      server.watcher.on('add', handleCatalogChange);
      server.watcher.on('unlink', handleCatalogChange);
    },
  };
}

function razorpayDevApiPlugin(mode) {
  const ROUTES = {
    '/api/contact': path.resolve(__dirname, 'api/contact.js'),
    '/api/razorpay/create-order': path.resolve(__dirname, 'api/razorpay/create-order.js'),
    '/api/razorpay/verify-payment': path.resolve(__dirname, 'api/razorpay/verify-payment.js'),
  };
  const SERVER_ENV_KEYS = new Set([
    'GMAIL_USER',
    'GMAIL_APP_PASSWORD',
    'RAZORPAY_KEY_ID',
    'RAZORPAY_KEY_SECRET',
    'FIREBASE_SERVICE_ACCOUNT_JSON',
    'FIREBASE_PROJECT_ID',
    'FIREBASE_CLIENT_EMAIL',
    'FIREBASE_PRIVATE_KEY',
    'VITE_FIREBASE_API_KEY',
  ]);

  const loadFreshServerEnv = () => {
    const envFiles = ['.env', '.env.local', `.env.${mode}`, `.env.${mode}.local`];
    const parsed = {};

    for (const fileName of envFiles) {
      const filePath = path.join(__dirname, fileName);
      if (!fs.existsSync(filePath)) continue;

      const content = fs.readFileSync(filePath, 'utf8');
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;

        const eqIndex = line.indexOf('=');
        if (eqIndex <= 0) continue;

        const key = line.slice(0, eqIndex).trim();
        if (!SERVER_ENV_KEYS.has(key)) continue;

        let value = line.slice(eqIndex + 1).trim();
        if (
          (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
          (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
        ) {
          value = value.slice(1, -1);
        }
        parsed[key] = value;
      }
    }

    for (const [key, value] of Object.entries(parsed)) {
      process.env[key] = value;
    }
  };

  return {
    name: 'razorpay-dev-api',
    configureServer(server) {
      // Load server-only .env keys into Node dev process only (never exposed to client bundle)
      loadFreshServerEnv();

      server.middlewares.use(async (req, res, next) => {
        const urlPath = String(req.url || '').split('?')[0];
        const modulePath = ROUTES[urlPath];
        if (!modulePath) {
          next();
          return;
        }

        // Always re-read .env files so edits take effect immediately without stale cached values
        loadFreshServerEnv();

        const adaptedRes = res;
        adaptedRes.status = (code) => {
          res.statusCode = code;
          return adaptedRes;
        };
        adaptedRes.json = (payload) => {
          if (!res.headersSent) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
          }
          res.end(JSON.stringify(payload));
        };

        try {
          const mod = await import(`${pathToFileURL(modulePath).href}?t=${Date.now()}`);
          await mod.default(req, adaptedRes);
        } catch (err) {
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: err?.message || 'Internal dev API error' }));
          }
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  return {
    plugins: [react(), syncCertificationsCatalogPlugin(), razorpayDevApiPlugin(mode)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    server: {
      port: 5173,
      fs: {
        deny: ['functions', 'scripts', 'api', '.env', '.env.*'],
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks: {
            'react-vendor': ['react', 'react-dom', 'react-router-dom'],
            'firebase-vendor': ['firebase/app', 'firebase/auth', 'firebase/firestore', 'firebase/functions', 'firebase/app-check'],
            'charts-vendor': ['recharts'],
            'markdown-vendor': ['react-markdown', 'remark-gfm', 'remark-math', 'rehype-katex', 'katex'],
          },
        },
      },
    },
  };
});
