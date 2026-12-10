import vinext from "vinext";
import { defineConfig } from "vite";
import hostingConfig from "./.openai/hosting.json";
import { sites } from "./build/sites-vite-plugin";

// 本番はご本人の Cloudflare（Intimate アカウント）の D1 `nouiki-lab`。
const NOUIKI_D1_DATABASE_ID = "16df110e-e1d6-40eb-8e2e-264e5827d61e";

const { d1, r2 } = hostingConfig;

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";

const localBindingConfig = {
  name: "nouiki-lab",
  account_id: "237635ef19dcf47fc6709fefe53e4c18",
  compatibility_date: "2026-08-01",
  workers_dev: true,
  routes: [
    { pattern: "nouiki-lab.com", custom_domain: true },
    { pattern: "www.nouiki-lab.com", custom_domain: true },
  ],
  main: "./worker/index.ts",
  // ステップメールの送信（worker/step-mail.ts）。毎時0分に、送る時刻が来た人へ送る。
  triggers: { crons: ["0 * * * *"] },
  compatibility_flags: ["nodejs_compat"],
  vars: {
    INBOUND_FORWARD_EMAIL: "sey.nouiki@gmail.com",
    SUBSCRIBE_FROM_EMAIL: "notify@nouiki-lab.com",
    SUBSCRIBE_NOTIFY_EMAIL: "sey.nouiki@gmail.com",
  },
  send_email: [
    {
      name: "EMAIL",
      remote: true,
    },
  ],
  d1_databases: d1
    ? [
        {
          binding: d1,
          database_name: "nouiki-lab",
          database_id: NOUIKI_D1_DATABASE_ID,
        },
      ]
    : [],
  r2_buckets: r2
    ? [
        {
          binding: r2,
          bucket_name: "site-creator-r2",
        },
      ]
    : [],
};

export default defineConfig(async () => {
  // Keep Wrangler and Miniflare state project-local. These are non-secret tool
  // settings; application environment belongs in ignored `.env*` files.
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  return {
    server: isCodexSeatbeltSandbox
      ? { watch: { useFsEvents: false, usePolling: true } }
      : undefined,
    plugins: [
      vinext(),
      sites(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        config: localBindingConfig,
      }),
    ],
  };
});
