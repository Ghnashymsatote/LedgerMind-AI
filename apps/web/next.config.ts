import type { NextConfig } from "next";

import { apiBaseUrl as api } from "./config/api";

const config: NextConfig = {
  devIndicators: false,
  transpilePackages: ["@ledgermind/ui"],
  allowedDevOrigins: ["127.0.0.1"],
  async rewrites() {
    return [
      { source: "/api/auth/:action(login|logout|me)", destination: `${api}/auth/:action` },
      { source: "/api/suppliers", destination: `${api}/suppliers` },
      { source: "/api/suppliers/:id", destination: `${api}/suppliers/:id` },
      { source: "/api/tally/status", destination: `${api}/tally/status` },
      { source: "/api/tally/ledgers", destination: `${api}/tally/ledgers` },
      { source: "/api/tally/ledgers/suppliers", destination: `${api}/tally/ledgers/suppliers` },
      { source: "/api/sync-jobs", destination: `${api}/sync-jobs` },
      { source: "/api/sync-jobs/:id/verification-history", destination: `${api}/sync-jobs/:id/verification-history` },
      { source: "/api/dashboard", destination: `${api}/dashboard` },
      { source: "/api/invoices", destination: `${api}/invoices` },
      { source: "/api/invoices/:id/extraction/retry", destination: `${api}/invoices/:id/extraction/retry` },
      { source: "/api/invoices/:id/review", destination: `${api}/invoices/:id/review` },
      { source: "/api/invoices/:id/file", destination: `${api}/invoices/:id/file` },
      { source: "/api/invoices/:id/purchase-voucher", destination: `${api}/invoices/:id/purchase-voucher` },
      { source: "/api/invoices/:id/tally-purchase", destination: `${api}/invoices/:id/tally-purchase` },
      { source: "/api/invoices/:segment", destination: `${api}/invoices/:segment` },
    ];
  },
};

export default config;
