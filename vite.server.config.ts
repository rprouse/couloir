import { defineConfig } from 'vite'

// Bundles the server (server/main.ts → main.js) and its command line
// (server/cliMain.ts → cli.js), with the shared src/storage code they import,
// into dist-server/. noExternal inlines hono and the rest, so the runtime
// image needs no node_modules; code both entries use lands in a shared chunk
// under dist-server/assets/. Kept separate from vite.config.ts so the React
// and PWA plugins never run against the server build.
export default defineConfig({
  publicDir: false,
  build: {
    ssr: true,
    outDir: 'dist-server',
    emptyOutDir: true,
    target: 'node22',
    rollupOptions: {
      input: { main: 'server/main.ts', cli: 'server/cliMain.ts' },
      output: { entryFileNames: '[name].js' },
      // BetterAuth loads this optional package with a guarded import() and
      // falls back to a no-op tracer when it's missing. Left to Vite, the
      // missing package becomes an empty stub module and the fallback never
      // runs, so keep it external: the import then fails at runtime as intended.
      external: ['@opentelemetry/api'],
    },
  },
  ssr: { noExternal: true },
})
