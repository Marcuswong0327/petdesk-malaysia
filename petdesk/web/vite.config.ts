import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, loadEnv, type Plugin, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import Icons from 'unplugin-icons/vite'
import { resolveFirebaseAuthProxyTarget } from './src/lib/authFlow'
import {
  buildDynamicReferralManifest,
  extractReferralCodeFromRequestUrl,
  injectReferralManifestIntoHtml,
} from './src/lib/referralHtml'

const NO_STORE_CACHE_CONTROL = 'no-store, no-cache, must-revalidate'

function resolveAppBuildId(command: 'serve' | 'build'): string {
  if (command === 'serve') return 'dev'
  const rawSha =
    process.env.RAILWAY_GIT_COMMIT_SHA ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    ''
  const shortSha = rawSha.trim().slice(0, 12)
  const stamp = Date.now().toString(36)
  return shortSha ? `${shortSha}-${stamp}` : `build-${stamp}`
}

function isSpaDocumentRequest(pathname: string, acceptHeader: string | undefined): boolean {
  if (pathname === '/' || pathname === '/index.html') return true
  if (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/__/') ||
    pathname.startsWith('/icons/') ||
    pathname.startsWith('/rewards/') ||
    pathname.startsWith('/uploads/')
  ) {
    return false
  }
  const hasFileExtension = /\/[^/]+\.[a-z0-9]+$/i.test(pathname)
  if (hasFileExtension) return false
  return !acceptHeader || acceptHeader.includes('text/html') || acceptHeader.includes('*/*')
}

function appVersionManifestPlugin(buildId: string): Plugin {
  return {
    name: 'petdesk-app-version-manifest',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify({ buildId, builtAt: new Date().toISOString() }, null, 2)}\n`,
      })
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url) {
          next()
          return
        }
        const pathname = new URL(req.url, 'http://localhost').pathname
        if (pathname === '/version.json') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.setHeader('Cache-Control', NO_STORE_CACHE_CONTROL)
          res.setHeader('Pragma', 'no-cache')
          res.setHeader('Expires', '0')
          res.end(JSON.stringify({ buildId: 'dev' }))
          return
        }
        next()
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url) {
          next()
          return
        }
        const pathname = new URL(req.url, 'http://localhost').pathname
        const accept = typeof req.headers?.accept === 'string' ? req.headers.accept : undefined
        if (
          pathname === '/version.json' ||
          pathname === '/petdesk-sw.js' ||
          isSpaDocumentRequest(pathname, accept)
        ) {
          res.setHeader('Cache-Control', NO_STORE_CACHE_CONTROL)
          res.setHeader('Pragma', 'no-cache')
          res.setHeader('Expires', '0')
        } else if (pathname.startsWith('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        } else if (
          pathname.startsWith('/icons/') ||
          pathname.startsWith('/rewards/') ||
          pathname === '/duitnow-plus-qr.png'
        ) {
          res.setHeader('Cache-Control', 'public, max-age=86400')
        }
        next()
      })
    },
  }
}

function dynamicReferralManifestPlugin(): Plugin {
  const manifestPath = resolve(__dirname, 'public/manifest.webmanifest')
  const distIndexPath = resolve(__dirname, 'dist/index.html')

  const createManifestMiddleware = () => {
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
      const refCode = extractReferralCodeFromRequestUrl(req.url)
      if (!refCode) {
        next()
        return
      }

      try {
        const baseManifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as Record<
          string,
          unknown
        >
        const dynamicManifest = buildDynamicReferralManifest(baseManifest, refCode)
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8')
        res.setHeader('Cache-Control', NO_STORE_CACHE_CONTROL)
        res.end(JSON.stringify(dynamicManifest))
      } catch {
        next()
      }
    }
  }

  const createPreviewHtmlMiddleware = () => {
    return (
      req: { method?: string; url?: string; headers?: Record<string, string | string[] | undefined> },
      res: {
        setHeader: (name: string, value: string) => void
        end: (body: string) => void
      },
      next: () => void,
    ) => {
      if ((req.method && req.method !== 'GET') || !req.url) {
        next()
        return
      }
      const parsed = new URL(req.url, 'http://localhost')
      const accept = typeof req.headers?.accept === 'string' ? req.headers.accept : undefined
      if (!isSpaDocumentRequest(parsed.pathname, accept)) {
        next()
        return
      }
      const refCode = extractReferralCodeFromRequestUrl(req.url)
      if (!refCode || !existsSync(distIndexPath)) {
        next()
        return
      }

      try {
        const html = readFileSync(distIndexPath, 'utf-8')
        const injectedHtml = injectReferralManifestIntoHtml(html, refCode)
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.setHeader('Cache-Control', NO_STORE_CACHE_CONTROL)
        res.setHeader('Pragma', 'no-cache')
        res.setHeader('Expires', '0')
        res.end(injectedHtml)
      } catch {
        next()
      }
    }
  }

  return {
    name: 'petdesk-dynamic-referral-manifest',
    transformIndexHtml(html, ctx) {
      const refCode = extractReferralCodeFromRequestUrl(ctx.originalUrl)
      return injectReferralManifestIntoHtml(html, refCode)
    },
    configureServer(server) {
      server.middlewares.use(createManifestMiddleware())
    },
    configurePreviewServer(server) {
      server.middlewares.use(createManifestMiddleware())
      server.middlewares.use(createPreviewHtmlMiddleware())
    },
  }
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, __dirname, '')
  const appBuildId = resolveAppBuildId(command)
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
    define: {
      __APP_BUILD_ID__: JSON.stringify(appBuildId),
    },
    plugins: [
      appVersionManifestPlugin(appBuildId),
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
