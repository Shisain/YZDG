// next.config.mjs
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const nextConfig = {
  experimental: {
    instrumentationHook: true,
    // Next.js 14 中该字段位于 experimental 下（Next 15 才提升为顶层 serverExternalPackages）。
    // 不 externalize 时 webpack 会把 node-cron 打进 bundle，导致 path/child_process 解析失败。
    serverComponentsExternalPackages: ['node-cron'],
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      // instrumentation.ts 会被单独打包，serverComponentsExternalPackages 对其不生效，
      // 需要在这里把 node-cron 显式标记为 external，运行时直接 require。
      const prev = config.externals;
      config.externals = Array.isArray(prev)
        ? [...prev, 'node-cron']
        : [prev, 'node-cron'].filter(Boolean);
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