import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Scans are uploaded through a server action, one file per call.
    serverActions: { bodySizeLimit: "30mb" },
    // /admin/* passes through middleware, which otherwise buffers only 10 MB of the request body.
    middlewareClientMaxBodySize: "30mb",
  },
  serverExternalPackages: ["firebase-admin", "archiver"],
  // The old Survey routes now lead to the Main study surveys page.
  async redirects() {
    return [
      { source: "/admin/survey/:path*", destination: "/admin/main", permanent: false },
    ];
  },
  // Firestore (via google-gax) loads .proto/.json files at runtime; make sure they are shipped in every
  // serverless function. Turbopack builds in Next 15 left them out, crashing every server route on Vercel.
  outputFileTracingIncludes: {
    "/**": ["./node_modules/google-gax/build/protos/**/*"],
  },
};

export default nextConfig;
