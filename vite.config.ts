import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Serves api/coach.js during `npm run dev`, as Vercel does in production. */
const localApi = (): Plugin => ({
  name: 'local-api',
  configureServer(server) {
    server.middlewares.use('/api/coach', async (req, res) => {
      if (req.method !== 'POST') {
        res.statusCode = 405;
        return res.end();
      }
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      // @ts-ignore plain JS function
      const { POST } = await import('./api/coach.js');
      const out: Response = await POST(
        new Request('http://localhost/api/coach', {
          method: 'POST',
          headers: { host: req.headers.host ?? '', origin: req.headers.origin ?? '', 'x-forwarded-host': req.headers.host ?? '' },
          body: Buffer.concat(chunks)
        })
      );
      res.statusCode = out.status;
      res.setHeader('content-type', 'application/json');
      res.end(await out.text());
    });
  }
});

export default defineConfig(({ command, mode }) => {
  // Server-side only. Never add keys to `define`: that publishes them in the browser bundle.
  if (command === 'serve') {
    const env = loadEnv(mode, '.', '');
    process.env.GEMINI_API_KEY ||= env.GEMINI_API_KEY || env.API_KEY || '';
    process.env.GEMINI_MODEL ||= env.GEMINI_MODEL || '';
  }
  return {
    server: { port: 3000, host: '0.0.0.0' },
    plugins: [react(), localApi()],
    resolve: { alias: { '@': path.resolve(__dirname, '.') } }
  };
});
