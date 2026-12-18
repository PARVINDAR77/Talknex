import type { NextConfig } from 'next';
import path from 'path';

const isDev = process.env.NODE_ENV !== 'production';

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  isDev ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://images.unsplash.com https://talknex.emperorsmartsolutions.com https://talknex.com",
  "font-src 'self' data:",
  "connect-src 'self' https://talknex.emperorsmartsolutions.com wss://talknex.emperorsmartsolutions.com https://talknex.com wss://talknex.com ws://localhost:* http://localhost:*",
  "media-src 'self' blob: data:",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join('; ');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typescript: {
    ignoreBuildErrors: false
  },
  eslint: {
    ignoreDuringBuilds: true
  },
  transpilePackages: [
    '@talknex/shared',
    '@talknex/contracts',
    '@talknex/validation',
    '@talknex/config'
  ],
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      '@talknex/shared': path.resolve(__dirname, '../../packages/shared/src'),
      '@talknex/contracts': path.resolve(__dirname, '../../packages/contracts/src'),
      '@talknex/validation': path.resolve(__dirname, '../../packages/validation/src'),
      '@talknex/config': path.resolve(__dirname, '../../packages/config/src')
    };
    return config;
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: CONTENT_SECURITY_POLICY },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(self), geolocation=(), payment=(), usb=()'
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload'
          }
        ]
      }
    ];
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'talknex.emperorsmartsolutions.com' },
      { protocol: 'https', hostname: 'talknex.com' }
    ]
  }
};

export default nextConfig;
