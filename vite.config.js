import { defineConfig, loadEnv } from 'vite';

// In local dev, serve /api/* from the same files Vercel deploys as serverless functions.
// If Gemini/Supabase keys are missing, a fake in-memory API is used so the UI can still be tried.
function apiDev(env) {
  const useMock = !env.GEMINI_API_KEY || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY;
  return {
    name: 'api-dev',
    configureServer(server) {
      if (useMock) {
        process.env.APP_PASSWORD ||= 'dev';
        server.config.logger.info('\n  [api] 키가 없어 가짜(mock) API로 실행합니다. 비밀번호: ' + process.env.APP_PASSWORD + '\n');
      }
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/')) return next();
        const name = req.url.slice(5).split('?')[0];
        if (!/^[a-z-]+$/.test(name)) return next();
        try {
          const file = useMock && name !== 'tts' ? '/dev/mock-api.js' : `/api/${name}.js`;
          const mod = await server.ssrLoadModule(file);
          await (useMock && name !== 'tts' ? mod.handle(name, req, res) : mod.default(req, res));
        } catch (e) {
          server.config.logger.error(e.stack || String(e));
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: String(e.message || e) }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  Object.assign(process.env, env);
  return {
    plugins: [apiDev(env)],
    esbuild: { jsx: 'automatic' },
    server: { host: true },
  };
});
