export interface AppUpdate {
  version: string;
  build: number;
  url: string;
}

const DOWNLOAD_PREFIX = 'https://github.com/blk002/qg-prf-taf-app/releases/download/';

/**
 * Lê a resposta "última versão" do GitHub. Devolve a atualização só quando ela é mais nova
 * que o app instalado e o APK está no endereço oficial do projeto.
 */
export function readRelease(release: unknown, installedBuild: number): AppUpdate | null {
  const { tag_name: tag, assets } = (release ?? {}) as { tag_name?: unknown; assets?: unknown };
  const match = typeof tag === 'string' ? /^v(\d+\.\d+\.(\d+))$/.exec(tag) : null;
  if (!match || !Array.isArray(assets)) return null;
  const build = Number(match[2]);
  if (build <= installedBuild) return null;
  const url = assets
    .map((a: { browser_download_url?: unknown } | null) => a?.browser_download_url)
    .find((u): u is string => typeof u === 'string' && u.startsWith(DOWNLOAD_PREFIX) && u.endsWith('.apk'));
  return url ? { version: match[1], build, url } : null;
}
