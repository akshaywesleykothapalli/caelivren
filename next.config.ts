import type { NextConfig } from 'next';
const config: NextConfig = { poweredByHeader: false, agentRules: false, turbopack: { root: process.cwd() }, devIndicators: false, serverExternalPackages: ['@bloxchain/sdk'], async headers(){return [{source:'/:path*',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'X-Frame-Options',value:'DENY'},{key:'Referrer-Policy',value:'same-origin'},{key:'Content-Security-Policy',value:"frame-ancestors 'none'; base-uri 'self'; object-src 'none'"}]}];}, experimental: { cpus: 2, agentUpgrade: false } };
export default config;
