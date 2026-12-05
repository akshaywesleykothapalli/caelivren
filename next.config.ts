import type { NextConfig } from 'next';
const config: NextConfig = { poweredByHeader: false, agentRules: false, turbopack: { root: process.cwd() }, devIndicators: false, serverExternalPackages: ['@bloxchain/sdk'], experimental: { cpus: 2, agentUpgrade: false } };
export default config;
