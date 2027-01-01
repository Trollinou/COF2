import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";
import {
  BOOKS,
  writeBookManifest,
} from "../../scripts/generate-book-manifest.mjs";

const DATA_DIR = path.resolve(import.meta.dirname, "../../src/data");
const BACKUP_DIR = path.resolve(DATA_DIR, "backups");
const ALLOWED_FILES = [
  "paths",
  "profiles",
  "peoples",
  "deities",
  "equipment",
  "tables",
] as const;
type DataFile = (typeof ALLOWED_FILES)[number];
type BookId = (typeof BOOKS)[number];

interface PackBackupSnapshot {
  version: 1;
  book: BookId;
  fileKey: DataFile;
  files: Record<string, string | null>;
}

const ALLOWED_LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isAllowedLocalOrigin(origin: string, expectedPort: number): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "http:") return false;
    if (!ALLOWED_LOCAL_HOSTNAMES.has(parsed.hostname)) return false;
    return parsed.port === String(expectedPort);
  } catch {
    return false;
  }
}

function isValidBook(value: string): value is BookId {
  return (BOOKS as readonly string[]).includes(value);
}

function isValidDataFile(value: string): value is DataFile {
  return (ALLOWED_FILES as readonly string[]).includes(value);
}

function stampSource<T extends Record<string, unknown>>(
  items: T[],
  book: BookId,
): T[] {
  return items.map((item) => ({ ...item, source: item.source ?? book }));
}

async function readJsonIfExists(filePath: string): Promise<unknown | null> {
  if (!fs.existsSync(filePath)) return null;
  const content = await fs.promises.readFile(filePath, "utf-8");
  return JSON.parse(content);
}

async function writeAtomic(filePath: string, content: string): Promise<void> {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp`;
  await fs.promises.writeFile(tempPath, content, "utf-8");
  await fs.promises.rename(tempPath, filePath);
}

async function readRawIfExists(filePath: string): Promise<string | null> {
  if (!fs.existsSync(filePath)) return null;
  return fs.promises.readFile(filePath, "utf-8");
}

async function loadMergedDataset(): Promise<Record<string, unknown>> {
  const paths: Array<Record<string, unknown>> = [];
  const profiles: Array<Record<string, unknown>> = [];
  const peoples: Array<Record<string, unknown>> = [];
  const deities: Array<Record<string, unknown>> = [];
  const armors: Array<Record<string, unknown>> = [];
  const weapons: Array<Record<string, unknown>> = [];
  let baseEquipment: Record<string, unknown> = {};
  let tables: Record<string, unknown> = {};

  for (const book of BOOKS) {
    const bookDir = path.join(DATA_DIR, book);
    if (!fs.existsSync(bookDir)) continue;

    const peoplesRaw = await readJsonIfExists(
      path.join(bookDir, "peoples.json"),
    );
    if (Array.isArray(peoplesRaw)) {
      peoples.push(
        ...stampSource(peoplesRaw as Array<Record<string, unknown>>, book),
      );
    }

    const profilesRaw = await readJsonIfExists(
      path.join(bookDir, "profiles.json"),
    );
    if (Array.isArray(profilesRaw)) {
      profiles.push(
        ...stampSource(profilesRaw as Array<Record<string, unknown>>, book),
      );
    }

    const deitiesRaw = await readJsonIfExists(
      path.join(bookDir, "deities.json"),
    );
    if (Array.isArray(deitiesRaw)) {
      deities.push(
        ...stampSource(deitiesRaw as Array<Record<string, unknown>>, book),
      );
    }

    const equipRaw = await readJsonIfExists(
      path.join(bookDir, "equipment.json"),
    );
    if (equipRaw && typeof equipRaw === "object") {
      const equipObj = equipRaw as Record<string, unknown>;
      if (book === "base") {
        baseEquipment = equipObj;
      }
      if (Array.isArray(equipObj.armors)) {
        armors.push(
          ...stampSource(
            equipObj.armors as Array<Record<string, unknown>>,
            book,
          ),
        );
      }
      if (Array.isArray(equipObj.weapons)) {
        weapons.push(
          ...stampSource(
            equipObj.weapons as Array<Record<string, unknown>>,
            book,
          ),
        );
      }
    }

    const tablesRaw = await readJsonIfExists(path.join(bookDir, "tables.json"));
    if (tablesRaw && typeof tablesRaw === "object" && book === "base") {
      tables = tablesRaw as Record<string, unknown>;
    }

    const pathsDir = path.join(bookDir, "paths");
    if (fs.existsSync(pathsDir) && fs.statSync(pathsDir).isDirectory()) {
      const pathFiles = (await fs.promises.readdir(pathsDir))
        .filter((f) => f.endsWith(".json"))
        .sort();
      for (const file of pathFiles) {
        const typeRaw = await readJsonIfExists(path.join(pathsDir, file));
        if (Array.isArray(typeRaw)) {
          paths.push(
            ...stampSource(typeRaw as Array<Record<string, unknown>>, book),
          );
        }
      }
    }
  }

  return {
    books: [...BOOKS],
    paths,
    profiles,
    peoples,
    deities,
    equipment: {
      ...baseEquipment,
      armors,
      weapons,
    },
    tables,
  };
}

async function listTargetFiles(
  book: BookId,
  fileKey: DataFile,
): Promise<string[]> {
  const bookDir = path.join(DATA_DIR, book);
  if (fileKey === "paths") {
    const pathsDir = path.join(bookDir, "paths");
    if (!fs.existsSync(pathsDir)) return [];
    const files = await fs.promises.readdir(pathsDir);
    return files
      .filter((f) => f.endsWith(".json"))
      .sort()
      .map((f) => path.posix.join("paths", f));
  }
  return [`${fileKey}.json`];
}

async function createPackBackup(
  book: BookId,
  fileKey: DataFile,
): Promise<string> {
  await fs.promises.mkdir(BACKUP_DIR, { recursive: true });
  const bookDir = path.join(DATA_DIR, book);
  const relFiles = await listTargetFiles(book, fileKey);
  const files: Record<string, string | null> = {};
  for (const rel of relFiles) {
    files[rel] = await readRawIfExists(path.join(bookDir, rel));
  }
  const snapshot: PackBackupSnapshot = {
    version: 1,
    book,
    fileKey,
    files,
  };
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupFileName = `${book}__${fileKey}.${timestamp}.bak`;
  const backupPath = path.join(BACKUP_DIR, backupFileName);
  await writeAtomic(backupPath, `${JSON.stringify(snapshot, null, 2)}\n`);

  // Rotation des sauvegardes : max 15 snapshots par couple livre/catégorie
  try {
    const prefix = `${book}__${fileKey}.`;
    const allFiles = await fs.promises.readdir(BACKUP_DIR);
    const matching = allFiles
      .filter((f) => f.startsWith(prefix) && f.endsWith(".bak"))
      .sort();
    if (matching.length > 15) {
      for (const oldFile of matching.slice(0, matching.length - 15)) {
        await fs.promises
          .unlink(path.join(BACKUP_DIR, oldFile))
          .catch(() => {});
      }
    }
  } catch {
    // Ignore backup cleanup errors
  }

  return backupFileName;
}

async function readJsonBody(
  req: AsyncIterable<Buffer | string>,
): Promise<unknown> {
  const MAX_BODY_BYTES = 10 * 1024 * 1024;
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_BODY_BYTES) {
      const err = new Error("Payload trop volumineux (limite 10 Mo)");
      (err as { statusCode?: number }).statusCode = 413;
      throw err;
    }
    chunks.push(buf);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf-8"));
}

async function savePackFile(
  book: BookId,
  fileKey: DataFile,
  parsedData: unknown,
): Promise<number> {
  const bookDir = path.join(DATA_DIR, book);
  let bytesWritten = 0;

  if (fileKey === "paths") {
    if (!Array.isArray(parsedData)) {
      throw new Error("Les voies doivent être un tableau JSON");
    }
    const byType = new Map<string, Array<Record<string, unknown>>>();
    for (const rawItem of parsedData) {
      if (!rawItem || typeof rawItem !== "object") {
        throw new Error("Élément de voie invalide");
      }
      const item = rawItem as Record<string, unknown>;
      const type = String(item.type ?? "").trim();
      if (!/^[a-z0-9_]+$/.test(type)) {
        throw new Error(`Type de voie invalide: "${type}"`);
      }
      const normalized = { ...item, source: book };
      if (!byType.has(type)) byType.set(type, []);
      byType.get(type)?.push(normalized);
    }

    const pathsDir = path.join(bookDir, "paths");
    await fs.promises.mkdir(pathsDir, { recursive: true });
    const existing = (await fs.promises.readdir(pathsDir)).filter((f) =>
      f.endsWith(".json"),
    );
    const keepFiles = new Set<string>();
    for (const [type, items] of byType) {
      const fileName = `${type}.json`;
      keepFiles.add(fileName);
      const formatted = `${JSON.stringify(items, null, 2)}\n`;
      await writeAtomic(path.join(pathsDir, fileName), formatted);
      bytesWritten += Buffer.byteLength(formatted, "utf-8");
    }
    for (const file of existing) {
      if (!keepFiles.has(file)) {
        await fs.promises.unlink(path.join(pathsDir, file));
      }
    }
    return bytesWritten;
  }

  if (fileKey === "tables") {
    if (book !== "base") {
      throw new Error("tables.json appartient exclusivement au livre base");
    }
    const formatted = `${JSON.stringify(parsedData, null, 2)}\n`;
    await writeAtomic(path.join(bookDir, "tables.json"), formatted);
    return Buffer.byteLength(formatted, "utf-8");
  }

  const targetPath = path.join(bookDir, `${fileKey}.json`);
  if (fileKey === "equipment") {
    const obj = parsedData as Record<string, unknown>;
    const armors = Array.isArray(obj.armors)
      ? (obj.armors as Array<Record<string, unknown>>).map((a) => ({
          ...a,
          source: book,
        }))
      : [];
    const weapons = Array.isArray(obj.weapons)
      ? (obj.weapons as Array<Record<string, unknown>>).map((w) => ({
          ...w,
          source: book,
        }))
      : [];
    if (book === "base") {
      const formatted = `${JSON.stringify({ ...obj, armors, weapons }, null, 2)}\n`;
      await writeAtomic(targetPath, formatted);
      return Buffer.byteLength(formatted, "utf-8");
    }
    if (armors.length === 0 && weapons.length === 0) {
      if (fs.existsSync(targetPath)) {
        await fs.promises.unlink(targetPath);
      }
      return 0;
    }
    const formatted = `${JSON.stringify({ armors, weapons }, null, 2)}\n`;
    await writeAtomic(targetPath, formatted);
    return Buffer.byteLength(formatted, "utf-8");
  }

  if (!Array.isArray(parsedData)) {
    throw new Error(`${fileKey}.json doit être un tableau JSON`);
  }
  const normalized = (parsedData as Array<Record<string, unknown>>).map(
    (item) => ({ ...item, source: book }),
  );
  if (normalized.length === 0 && book !== "base") {
    if (fs.existsSync(targetPath)) {
      await fs.promises.unlink(targetPath);
    }
    return 0;
  }
  const formatted = `${JSON.stringify(normalized, null, 2)}\n`;
  await writeAtomic(targetPath, formatted);
  return Buffer.byteLength(formatted, "utf-8");
}

function dataApiPlugin(): Plugin {
  return {
    name: "cof2-data-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/api/")) {
          return next();
        }

        res.setHeader("Content-Type", "application/json; charset=utf-8");

        const origin = req.headers.origin;
        const secFetchSite = req.headers["sec-fetch-site"];
        const addr = server.httpServer?.address();
        const boundPort =
          typeof addr === "object" && addr !== null && "port" in addr
            ? (addr as AddressInfo).port
            : (server.config.server.port ?? 5180);

        if (
          secFetchSite &&
          secFetchSite !== "same-origin" &&
          secFetchSite !== "none"
        ) {
          res.statusCode = 403;
          res.end(
            JSON.stringify({
              error: "Accès cross-site refusé (protection CSRF)",
            }),
          );
          return;
        }
        if (origin && !isAllowedLocalOrigin(origin, boundPort)) {
          res.statusCode = 403;
          res.end(JSON.stringify({ error: "Origine non autorisée" }));
          return;
        }

        try {
          // 1. GET /api/data -> fusionne tous les packs
          if (req.method === "GET" && req.url === "/api/data") {
            const merged = await loadMergedDataset();
            res.statusCode = 200;
            res.end(JSON.stringify(merged));
            return;
          }

          // 2. GET /api/backups -> liste des sauvegardes disponibles
          if (req.method === "GET" && req.url === "/api/backups") {
            if (!fs.existsSync(BACKUP_DIR)) {
              res.statusCode = 200;
              res.end(JSON.stringify([]));
              return;
            }
            const files = await fs.promises.readdir(BACKUP_DIR);
            const backups = files
              .filter((f) => f.endsWith(".bak"))
              .sort()
              .reverse()
              .map((f) => {
                const stat = fs.statSync(path.join(BACKUP_DIR, f));
                return {
                  filename: f,
                  size: stat.size,
                  createdAt: stat.mtime.toISOString(),
                };
              });
            res.statusCode = 200;
            res.end(JSON.stringify(backups));
            return;
          }

          // 3. POST /api/packs/:book/:fileKey -> sauvegarde atomique par pack + régénération manifeste
          if (req.method === "POST" && req.url.startsWith("/api/packs/")) {
            const segments = req.url.replace("/api/packs/", "").split("/");
            if (segments.length !== 2) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: "Route /api/packs invalide" }));
              return;
            }
            const [bookRaw, fileRaw] = segments;
            if (!isValidBook(bookRaw) || !isValidDataFile(fileRaw)) {
              res.statusCode = 400;
              res.end(
                JSON.stringify({
                  error: `Pack ou fichier non autorisé: ${bookRaw}/${fileRaw}`,
                }),
              );
              return;
            }
            if (fileRaw === "tables" && bookRaw !== "base") {
              res.statusCode = 400;
              res.end(
                JSON.stringify({
                  error: "tables.json appartient uniquement au livre base",
                }),
              );
              return;
            }

            const parsedData = await readJsonBody(req);
            if (!parsedData || typeof parsedData !== "object") {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: "Contenu JSON invalide" }));
              return;
            }

            const backupFileName = await createPackBackup(bookRaw, fileRaw);
            const bytes = await savePackFile(bookRaw, fileRaw, parsedData);
            writeBookManifest(DATA_DIR);

            res.statusCode = 200;
            res.end(
              JSON.stringify({
                success: true,
                book: bookRaw,
                file: fileRaw,
                backup: backupFileName,
                bytes,
              }),
            );
            return;
          }

          // 4. POST /api/restore/:backupFilename -> restauration d'un snapshot + régénération manifeste
          if (req.method === "POST" && req.url.startsWith("/api/restore/")) {
            const backupFilename = path.basename(
              req.url.replace("/api/restore/", "").trim(),
            );
            const sourceBackup = path.join(BACKUP_DIR, backupFilename);
            if (!fs.existsSync(sourceBackup)) {
              res.statusCode = 404;
              res.end(JSON.stringify({ error: "Sauvegarde introuvable" }));
              return;
            }

            const raw = await fs.promises.readFile(sourceBackup, "utf-8");
            const snapshot = JSON.parse(raw) as Partial<PackBackupSnapshot>;
            if (
              snapshot.version !== 1 ||
              !snapshot.book ||
              !isValidBook(snapshot.book) ||
              !snapshot.fileKey ||
              !isValidDataFile(snapshot.fileKey) ||
              !snapshot.files ||
              typeof snapshot.files !== "object"
            ) {
              res.statusCode = 400;
              res.end(
                JSON.stringify({ error: "Format de snapshot non reconnu" }),
              );
              return;
            }

            const bookDir = path.resolve(DATA_DIR, snapshot.book);
            const restoredPaths = new Set<string>();
            for (const [relPath, fileContent] of Object.entries(
              snapshot.files,
            )) {
              const resolved = path.resolve(bookDir, relPath);
              if (!resolved.startsWith(`${bookDir}${path.sep}`)) {
                res.statusCode = 400;
                res.end(
                  JSON.stringify({
                    error: `Chemin de restauration invalide: ${relPath}`,
                  }),
                );
                return;
              }
              restoredPaths.add(resolved);
              if (fileContent === null) {
                if (fs.existsSync(resolved)) {
                  await fs.promises.unlink(resolved);
                }
              } else {
                await writeAtomic(resolved, fileContent);
              }
            }

            if (snapshot.fileKey === "paths") {
              const pathsDir = path.join(bookDir, "paths");
              if (fs.existsSync(pathsDir)) {
                const existing = await fs.promises.readdir(pathsDir);
                for (const file of existing) {
                  if (!file.endsWith(".json")) continue;
                  const full = path.resolve(pathsDir, file);
                  if (!restoredPaths.has(full)) {
                    await fs.promises.unlink(full);
                  }
                }
              }
            }

            writeBookManifest(DATA_DIR);

            res.statusCode = 200;
            res.end(
              JSON.stringify({ success: true, restored: backupFilename }),
            );
            return;
          }

          next();
        } catch (err: unknown) {
          console.error("[COF2 Data Editor Error]", err);
          const status =
            err instanceof Error && "statusCode" in err
              ? Number((err as { statusCode?: number }).statusCode) || 500
              : 500;
          res.statusCode = status;
          const message =
            err instanceof Error
              ? err.message
              : "Erreur interne du serveur de données";
          res.end(JSON.stringify({ error: message }));
        }
      });
    },
  };
}

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), tailwindcss(), dataApiPlugin()],
  server: {
    port: 5180,
    open: true,
  },
});
