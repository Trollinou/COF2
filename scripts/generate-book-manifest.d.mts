export const BOOKS: readonly ["base", "compagnon", "atlas", "couronne"];

export interface BookManifest {
  books: string[];
  peoples: Record<string, string>;
  profiles: Record<string, string>;
  paths: Record<string, string>;
  deities: Record<string, string>;
  deityAliases: Record<string, string>;
  armors: Record<string, string>;
  weapons: Record<string, string>;
}

export function buildBookManifest(dataDir?: string): BookManifest;
export function writeBookManifest(dataDir?: string): {
  outPath: string;
  manifest: BookManifest;
};
