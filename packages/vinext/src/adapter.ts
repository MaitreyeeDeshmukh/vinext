/**
 * vinext deployment adapter interface.
 * Ref: https://github.com/cloudflare/vinext/issues/80
 */

export type ProjectInfo = {
  root: string;
  isAppRouter: boolean;
  isPagesRouter: boolean;
  hasViteConfig: boolean;
  hasWorkerEntry: boolean;
  projectName: string;
  hasISR: boolean;
  hasTypeModule: boolean;
  hasMDX: boolean;
  hasCodeHike: boolean;
  nativeModulesToStub: string[];
};

export type GeneratedFile = {
  path: string;
  content: string;
  label: string;
};

export type MissingDep = {
  package: string;
  dev?: boolean;
};

export type DeployContext = {
  root: string;
  info: ProjectInfo;
  preview: boolean;
  env?: string;
};

export interface DeployAdapter {
  name: string;
  detectProject?: (root: string) => Partial<ProjectInfo>;
  getMissingDeps?: (info: ProjectInfo) => MissingDep[];
  validateConfig?: (root: string, info: ProjectInfo) => void;
  getFilesToGenerate?: (info: ProjectInfo) => GeneratedFile[];
  deploy: (ctx: DeployContext) => Promise<string | null>;
}
