import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import Icons from 'unplugin-icons/vite'

const REFERRAL_CODE_REGEX = /^[A-Z0-9]{3,24}$/

function dynamicReferralManifestPlugin(): Plugin {
  const manifestPath = resolve(__dirname, 'public/manifest.webmanifest')

  const createMiddleware = () => {
    return (
      req: { url?: string },
      res: {
        setHeader: (name: string, value: string) => void
        end: (body: string) => void
      },
      next: () => void,
    ) => {
      if (!req.url || !req.url.startsWith('/manifest.webmanifest')) {
        next()
        return
      }
      const parsed = new URL(req.url, 'http://localhost')
      const rawRef = parsed.searchParams.get('ref')?.trim().toUpperCase() || ''
      if (!rawRef || !REFERRAL_CODE_REGEX.test(rawRef)) {
        next()
        return
      }

      try {
        const baseManifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as Record<
          string,
          unknown
        >
        const dynamicManifest = {
          ...baseManifest,
          start_url: `/login?ref=${encodeURIComponent(rawRef)}`,
        }
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(JSON.stringify(dynamicManifest))
      } catch {
        next()
      }
    }
  }

  return {
    name: 'petdesk-dynamic-referral-manifest',
    configureServer(server) {
      server.middlewares.use(createMiddleware())
    },
    configurePreviewServer(server) {
      server.middlewares.use(createMiddleware())
    },
  }
}

export default defineConfig({
  plugins: [
    dynamicReferralManifestPlugin(),
    react(),
    tailwindcss(),
    Icons({
      compiler: 'jsx',
      jsx: 'react',
    }),
  ],
  preview: {
    allowedHosts: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
})
