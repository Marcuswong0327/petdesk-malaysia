import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, loadEnv, type Plugin, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import Icons from 'unplugin-icons/vite'
import { resolveFirebaseAuthProxyTarget } from './src/lib/authFlow'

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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, '')
  const firebaseProxyTarget = resolveFirebaseAuthProxyTarget(
    process.env.VITE_FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID,
    process.env.VITE_FIREBASE_AUTH_DOMAIN || env.VITE_FIREBASE_AUTH_DOMAIN,
  )

  const firebaseAuthProxy: Record<string, ProxyOptions> = firebaseProxyTarget
    ? {
        '/__/auth': {
          target: firebaseProxyTarget,
          changeOrigin: true,
          secure: true,
        },
        '/__/firebase': {
          target: firebaseProxyTarget,
          changeOrigin: true,
          secure: true,
        },
      }
    : {}

  return {
    plugins: [
      dynamicReferralManifestPlugin(),
      react(),
      tailwindcss(),
      Icons({
        compiler: 'jsx',
        jsx: 'react',
      }),
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined
            if (id.includes('/firebase/') || id.includes('/@firebase/')) {
              return 'firebase'
            }
            if (id.includes('/@tanstack/')) {
              return 'query'
            }
            if (id.includes('/lucide-react/')) {
              return 'icons'
            }
            if (
              id.includes('/react-dom/') ||
              id.includes('/react-router') ||
              id.includes('/react/') ||
              id.includes('/scheduler/')
            ) {
              return 'react-vendor'
            }
            return undefined
          },
        },
      },
    },
    preview: {
      allowedHosts: true,
      proxy: {
        ...firebaseAuthProxy,
      },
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
        ...firebaseAuthProxy,
      },
    },
  }
})
