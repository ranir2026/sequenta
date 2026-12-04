import { copyFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Canvas import was first tested at /admin/ (at github.io, under the repo's old name, TodoApp). It's on the
// main page now, and this copy of the page stays only so links saved during testing still open the app. (GitHub Pages serves
// only files that exist; assets are linked from the base path, so the copy works unchanged.)
function adminPage() {
  return {
    name: 'admin-page',
    apply: 'build',
    async writeBundle(options) {
      const dir = options.dir ?? 'dist'
      await mkdir(join(dir, 'admin'), { recursive: true })
      await copyFile(join(dir, 'index.html'), join(dir, 'admin', 'index.html'))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), adminPage()],
  envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
  // Served from the root of sequenta.me (public/CNAME keeps the custom domain set on every deploy)
  base: '/',
  build: {
    rolldownOptions: {
      // The app, and the policy pages it links to (plain HTML sharing src/legal.css)
      input: {
        main: join(import.meta.dirname, 'index.html'),
        privacy: join(import.meta.dirname, 'privacy/index.html'),
        terms: join(import.meta.dirname, 'terms/index.html'),
        cookies: join(import.meta.dirname, 'cookies/index.html'),
      },
    },
  },
  test: {
    include: ['src/**/*.test.{js,jsx}', 'supabase/*.test.js', 'supabase/functions/**/*.test.js'],
    environment: 'node',
    // npm run test:coverage, and CI. Reported, not enforced: a threshold would fail a run for
    // deleting a well-tested file.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx}', 'supabase/functions/_shared/**/*.js'],
      exclude: ['**/*.test.{js,jsx}', 'src/__fixtures__/**', 'src/main.jsx'],
      reporter: ['text-summary', 'html', 'json-summary'],
      reportsDirectory: 'coverage',
    },
  },
})
