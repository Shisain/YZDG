
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const nextConfig = {
  async headers() {
    return [
      {
        source: '/',
        headers: [{ key: 'Cache-Control', value: 'no-store' }],
      },
      {
        source: '/login',
        headers: [{ key: 'Cache-Control', value: 'no-store' }],
      },
      {
        source: '/change-password',
        headers: [{ key: 'Cache-Control', value: 'no-store' }],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'X-DNS-Prefetch-Control', value: 'off' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; img-src 'self' data: https:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self' https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
          },
        ],
      },
    ];
  },
  experimental: {
    instrumentationHook: true,
    
    
    serverComponentsExternalPackages: [
      'node-cron',
      'axios',
      'crypto-js',
      'he',
      'cheerio',
      'dayjs',
      'qs',
      'big-integer',
      'webdav',
      '@tencent-ai/workbuddy-cloud-sdk',
    ],
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      
      
      const externalLibs = [
        'node-cron',
        'axios',
        'crypto-js',
        'he',
        'cheerio',
        'dayjs',
        'qs',
        'big-integer',
        'webdav',
        { '@tencent-ai/workbuddy-cloud-sdk': 'commonjs @tencent-ai/workbuddy-cloud-sdk' },
      ];
      const prev = config.externals;
      config.externals = Array.isArray(prev)
        ? [...prev, ...externalLibs]
        : [...[prev].filter(Boolean), ...externalLibs];
    } else {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        path: false,
        fs: false,
      };
    }
    return config;
  },
};

export default nextConfig;