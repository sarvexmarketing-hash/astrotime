import type { NextConfig } from "next";

const devBridgeConnectSrc =
  process.env.NODE_ENV !== "production"
    ? " http://localhost:5005 ws://localhost:5005 http://127.0.0.1:5005 ws://127.0.0.1:5005"
    : "";

const cspHeader = `
  default-src 'self';
  script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com https://www.googletagmanager.com https://www.google.com https://www.gstatic.com https://apis.google.com https://accounts.google.com https://*.firebaseapp.com https://*.googleapis.com;
  style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://www.gstatic.com https://accounts.google.com;
  font-src 'self' https://fonts.gstatic.com data:;
  img-src 'self' blob: data: https: https://www.google.com https://www.gstatic.com https://lh3.googleusercontent.com https://*.googleusercontent.com;
  frame-src 'self' https://checkout.razorpay.com https://api.razorpay.com https://www.google.com https://accounts.google.com https://recaptcha.google.com https://*.firebaseapp.com;
  connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://www.google-analytics.com https://analytics.google.com https://firebaseinstallations.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.googleapis.com https://accounts.google.com https://*.firebaseio.com https://www.google.com https: wss:${devBridgeConnectSrc};
  object-src 'none';
  base-uri 'self';
  form-action 'self';
  frame-ancestors 'none';
`.replace(/\s{2,}/g, ' ').trim();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: cspHeader,
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), geolocation=(self)",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
