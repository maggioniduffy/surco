import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  experimental: { cpus: 1, agentUpgrade: false },
  devIndicators: false,
};

export default config;
