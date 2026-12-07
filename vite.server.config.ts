import { defineConfig } from 'vite'

// Bundles server/main.ts (and the shared src/storage code it imports) into a
// single ESM file. noExternal inlines hono, so the runtime image needs no
// node_modules. Kept separate from vite.config.ts so the React and PWA
// plugins never run against the server build.
export default defineConfig({
  publicDir: false,
  build: {
    ssr: 'server/main.ts',
    outDir: 'dist-server',
    emptyOutDir: true,
    target: 'node22',
    rollupOptions: {
      output: { entryFileNames: 'main.js' },
      // BetterAuth loads this optional package with a guarded import() and
      // falls back to a no-op tracer when it's missing. Left to Vite, the
      // missing package becomes an empty stub module and the fallback never
      // runs, so keep it external: the import then fails at runtime as intended.
      external: ['@opentelemetry/api'],
    },
  },
  ssr: { noExternal: true },
})
