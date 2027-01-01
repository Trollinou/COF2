import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const BOOKS = ["base", "compagnon", "atlas", "couronne"];

const DEFAULT_DATA_DIR = path.resolve(import.meta.dirname, "../src/data");

function sortObjectKeys(obj) {
  const sorted = {};
  for (const key of Object.keys(obj).sort()) {
    sorted[key] = obj[key];
  }
  return sorted;
}

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw);
}

function recordEntry(map, id, book, source, label, filePath) {
  if (typeof id !== "string" || id.trim() === "") {
    throw new Error(`Invalid or missing id in ${filePath} (${label})`);
  }
  if (source !== undefined && source !== null && source !== "" && source !== book) {
    throw new Error(
      `Source mismatch for ${label} "${id}" in ${filePath}: found "${source}", expected "${book}"`,
    );
  }
  if (Object.hasOwn(map, id)) {
    throw new Error(
      `Duplicate ${label} id "${id}" in book "${book}" (already declared in "${map[id]}")`,
    );
  }
  map[id] = book;
}

export function buildBookManifest(dataDir = DEFAULT_DATA_DIR) {
  const peoples = {};
  const profiles = {};
  const paths = {};
  const deities = {};
  const armors = {};
  const weapons = {};
  const deityAliases = {};

  for (const book of BOOKS) {
    const bookDir = path.join(dataDir, book);
    if (!fs.existsSync(bookDir)) continue;

    const peoplesFile = path.join(bookDir, "peoples.json");
    const peoplesData = readJsonIfExists(peoplesFile);
    if (Array.isArray(peoplesData)) {
      for (const item of peoplesData) {
        recordEntry(peoples, item.id, book, item.source, "people", peoplesFile);
      }
    }

    const profilesFile = path.join(bookDir, "profiles.json");
    const profilesData = readJsonIfExists(profilesFile);
    if (Array.isArray(profilesData)) {
      for (const item of profilesData) {
        recordEntry(profiles, item.id, book, item.source, "profile", profilesFile);
      }
    }

    const deitiesFile = path.join(bookDir, "deities.json");
    const deitiesData = readJsonIfExists(deitiesFile);
    if (Array.isArray(deitiesData)) {
      for (const item of deitiesData) {
        recordEntry(deities, item.id, book, item.source, "deity", deitiesFile);
        const idAlias = item.id.toLowerCase();
        if (!Object.hasOwn(deityAliases, idAlias)) {
          deityAliases[idAlias] = book;
        }
        if (typeof item.name === "string" && item.name.trim() !== "") {
          const nameAlias = item.name.toLowerCase();
          if (!Object.hasOwn(deityAliases, nameAlias)) {
            deityAliases[nameAlias] = book;
          }
        }
        if (
          typeof item.domainPathId === "string" &&
          item.domainPathId.trim() !== ""
        ) {
          const dpAlias = item.domainPathId.toLowerCase();
          if (!Object.hasOwn(deityAliases, dpAlias)) {
            deityAliases[dpAlias] = book;
          }
        }
      }
    }

    const equipmentFile = path.join(bookDir, "equipment.json");
    const equipmentData = readJsonIfExists(equipmentFile);
    if (equipmentData && typeof equipmentData === "object") {
      if (Array.isArray(equipmentData.armors)) {
        for (const item of equipmentData.armors) {
          recordEntry(armors, item.id, book, item.source, "armor", equipmentFile);
        }
      }
      if (Array.isArray(equipmentData.weapons)) {
        for (const item of equipmentData.weapons) {
          recordEntry(weapons, item.id, book, item.source, "weapon", equipmentFile);
        }
      }
    }

    const pathsDir = path.join(bookDir, "paths");
    if (fs.existsSync(pathsDir) && fs.statSync(pathsDir).isDirectory()) {
      const pathFiles = fs
        .readdirSync(pathsDir)
        .filter((f) => f.endsWith(".json"))
        .sort();
      for (const file of pathFiles) {
        const filePath = path.join(pathsDir, file);
        const expectedType = path.basename(file, ".json");
        const pathItems = readJsonIfExists(filePath);
        if (!Array.isArray(pathItems)) {
          throw new Error(`Expected array in ${filePath}`);
        }
        for (const item of pathItems) {
          if (item.type !== expectedType) {
            throw new Error(
              `Path type mismatch for "${item.id}" in ${filePath}: found "${item.type}", expected "${expectedType}"`,
            );
          }
          recordEntry(paths, item.id, book, item.source, "path", filePath);
        }
      }
    }
  }

  return {
    books: [...BOOKS],
    peoples: sortObjectKeys(peoples),
    profiles: sortObjectKeys(profiles),
    paths: sortObjectKeys(paths),
    deities: sortObjectKeys(deities),
    deityAliases: sortObjectKeys(deityAliases),
    armors: sortObjectKeys(armors),
    weapons: sortObjectKeys(weapons),
  };
}

export function writeBookManifest(dataDir = DEFAULT_DATA_DIR) {
  const manifest = buildBookManifest(dataDir);
  const outPath = path.join(dataDir, "book-manifest.json");
  const tmpPath = `${outPath}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  fs.renameSync(tmpPath, outPath);
  return { outPath, manifest };
}

const isDirectRun =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const { outPath, manifest } = writeBookManifest();
  console.log(
    `Generated ${path.relative(process.cwd(), outPath)}: ` +
      `${Object.keys(manifest.peoples).length} peoples, ` +
      `${Object.keys(manifest.profiles).length} profiles, ` +
      `${Object.keys(manifest.paths).length} paths, ` +
      `${Object.keys(manifest.deities).length} deities, ` +
      `${Object.keys(manifest.armors).length} armors, ` +
      `${Object.keys(manifest.weapons).length} weapons.`,
  );
}
