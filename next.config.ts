import type { NextConfig } from 'next';

const IMMUTABLE_CACHE_HEADERS = [
  {
    key: 'Cache-Control',
    value: 'public, max-age=31536000, immutable',
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  compress: true,
  async headers() {
    return [
      {
        source: '/models/:path*',
        headers: IMMUTABLE_CACHE_HEADERS,
      },
      {
        source: '/porygon.webp',
        headers: IMMUTABLE_CACHE_HEADERS,
      },
      {
        source: '/porygon.png',
        headers: IMMUTABLE_CACHE_HEADERS,
      },
    ];
  },
};

export default nextConfig;
