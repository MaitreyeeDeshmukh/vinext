/**
 * @vinext/adapter-cloudflare
 * Cloudflare Workers deployment adapter for vinext.
 * Ref: https://github.com/cloudflare/vinext/issues/80
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync, type ExecFileSyncOptions } from "node:child_process";
import type { DeployAdapter, DeployContext, GeneratedFile, MissingDep, ProjectInfo } from "vinext/adapter";
import {
  buildWranglerDeployArgs,
  formatMissingCacheAdapterError,
  formatMissingCloudflarePluginError,
  generateAppRouterViteConfig,
  generateAppRouterWorkerEntry,
  generatePagesRouterViteConfig,
  generatePagesRouterWorkerEntry,
  generateWranglerConfig,
  isPackageResolvable,
  resolveWranglerBin,
  viteConfigHasCacheAdapter,
  viteConfigHasCloudflarePlugin,
} from "vinext/deploy";

export type CloudflareAdapterOptions = {
  experimentalTPR?: boolean;
  tprCoverage?: number;
  tprLimit?: number;
  tprWindow?: number;
};

type CloudflareProjectInfo = ProjectInfo & {
  hasCloudflarePlugin: boolean;
  hasWranglerConfig: boolean;
  hasWrangler: boolean;
  hasRscPlugin: boolean;
};

export function cloudflareAdapter(options: CloudflareAdapterOptions = {}): DeployAdapter {
  return {
    name: "cloudflare-workers",

    getMissingDeps(info: ProjectInfo): MissingDep[] {
      const cf = info as CloudflareProjectInfo;
      const missing: MissingDep[] = [];
      if (!cf.hasCloudflarePlugin) missing.push({ package: "@cloudflare/vite-plugin", dev: true });
      if (!cf.hasWrangler) missing.push({ package: "wrangler", dev: true });
      if (info.isAppRouter && !cf.hasRscPlugin) missing.push({ package: "@vitejs/plugin-rsc", dev: true });
      return missing;
    },

    validateConfig(root: string, info: ProjectInfo): void {
      if (info.hasViteConfig && !viteConfigHasCloudflarePlugin(root)) {
        throw new Error(formatMissingCloudflarePluginError({ isAppRouter: info.isAppRouter }));
      }
      if (info.hasISR && !viteConfigHasCacheAdapter(root)) {
        throw new Error(formatMissingCacheAdapterError({}));
      }
    },

    getFilesToGenerate(info: ProjectInfo): GeneratedFile[] {
      const files: GeneratedFile[] = [];
      const cf = info as CloudflareProjectInfo;
      if (!cf.hasWranglerConfig) {
        files.push({ path: path.join(info.root, "wrangler.jsonc"), content: generateWranglerConfig(info as any), label: "wrangler.jsonc" });
      }
      if (!info.hasWorkerEntry) {
        files.push({
          path: path.join(info.root, "worker", "index.ts"),
          content: info.isAppRouter ? generateAppRouterWorkerEntry() : generatePagesRouterWorkerEntry(),
          label: "worker/index.ts",
        });
      }
      if (!info.hasViteConfig) {
        files.push({
          path: path.join(info.root, "vite.config.ts"),
          content: info.isAppRouter ? generateAppRouterViteConfig(info as any) : generatePagesRouterViteConfig(info as any),
          label: "vite.config.ts",
        });
      }
      return files;
    },

    async deploy(ctx: DeployContext): Promise<string | null> {
      const { root, preview, env } = ctx;

      if (options.experimentalTPR) {
        const { runTPR } = await import("vinext/cloudflare");
        const tprResult = await runTPR({
          root,
          coverage: Math.max(1, Math.min(100, options.tprCoverage ?? 90)),
          limit: Math.max(1, options.tprLimit ?? 1000),
          window: Math.max(1, options.tprWindow ?? 24),
        });
        if (tprResult.skipped) console.log(`  TPR: Skipped (${tprResult.skipped})`);
      }

      const wranglerBin = resolveWranglerBin(root);
      const { args } = buildWranglerDeployArgs({ preview, env });
      console.log(env ? `\n  Deploying to env: ${env}...` : "\n  Deploying to production...");

      const execOpts: ExecFileSyncOptions = { cwd: root, stdio: "pipe", encoding: "utf-8", shell: process.platform === "win32" };
      const output = execFileSync(wranglerBin, args, execOpts) as string;

      if (output.trim()) {
        for (const line of output.trim().split("\n")) console.log(`  ${line}`);
      }

      const urlMatch = output.match(/https:\/\/[^\s]+\.workers\.dev[^\s]*/);
      return urlMatch ? urlMatch[0] : null;
    },
  };
}
