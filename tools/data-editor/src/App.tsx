import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { FullDataset } from "./audit";
import { runFullAudit } from "./audit";
import { Sidebar, type BookFilter, type Category } from "./components/Sidebar";
import { PathForm } from "./components/PathForm";
import { ProfileForm } from "./components/ProfileForm";
import { PeopleForm } from "./components/PeopleForm";
import { DeityForm } from "./components/DeityForm";
import { EquipmentForm } from "./components/EquipmentForm";
import { TablesForm } from "./components/TablesForm";
import { AuditDashboard } from "./components/AuditDashboard";
import {
  Save,
  RotateCcw,
  ShieldAlert,
  Archive,
  Trash2,
  CheckCircle,
  AlertCircle,
  Loader2,
  Lock,
} from "lucide-react";
import type {
  BookSource,
  PathData,
  ProfileData,
  PeopleData,
  DeityData,
  ArmorItem,
  WeaponItem,
} from "../../../src/types/cof2.ts";

type DataFileKey =
  "paths" | "profiles" | "peoples" | "deities" | "equipment" | "tables";

function packKey(book: BookSource, fileKey: DataFileKey): string {
  return `${book}:${fileKey}`;
}

function parsePackKey(key: string): { book: BookSource; fileKey: DataFileKey } {
  const [book, fileKey] = key.split(":");
  return { book: book as BookSource, fileKey: fileKey as DataFileKey };
}

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export const App: React.FC = () => {
  const [data, setData] = useState<FullDataset | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [savingFile, setSavingFile] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectedBook, setSelectedBook] = useState<BookFilter>("all");
  const [currentCategory, setCurrentCategory] = useState<Category>("paths");
  const [selectedId, setSelectedId] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [activeView, setActiveView] = useState<"editor" | "audit" | "backups">(
    "editor",
  );

  // Backups modal
  const [backupsList, setBackupsList] = useState<
    Array<{ filename: string; size: number; createdAt: string }>
  >([]);
  const [loadingBackups, setLoadingBackups] = useState<boolean>(false);

  // Dirty state tracking (per book:fileKey pack)
  const [dirtyPacks, setDirtyPacks] = useState<Set<string>>(new Set());

  // 1. Initial Load
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/data");
      if (!res.ok) throw new Error(`HTTP error ${res.status}`);
      const json = await res.json();
      setData(json);

      // Select first item if none selected
      if (json.paths?.length > 0) {
        setSelectedId(json.paths[0].id);
      }
    } catch (err: unknown) {
      setErrorMessage(
        `Impossible de charger les données: ${getErrorMessage(err)}`,
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // 2. Audit Run
  const auditIssues = useMemo(() => {
    if (!data) return [];
    return runFullAudit(data);
  }, [data]);

  // 3. Mark dirty helper
  const markDirty = (book: BookSource, file: DataFileKey) => {
    setDirtyPacks((prev) => new Set(prev).add(packKey(book, file)));
  };

  // 4. Save pack to server
  const handleSavePack = async (book: BookSource, fileKey: DataFileKey) => {
    if (!data) return;
    const key = packKey(book, fileKey);
    try {
      setSavingFile(key);
      setErrorMessage(null);
      let payload: unknown;
      if (fileKey === "paths") {
        payload = data.paths.filter((p) => (p.source ?? "base") === book);
      } else if (fileKey === "profiles") {
        payload = data.profiles.filter((p) => (p.source ?? "base") === book);
      } else if (fileKey === "peoples") {
        payload = data.peoples.filter((p) => (p.source ?? "base") === book);
      } else if (fileKey === "deities") {
        payload = data.deities.filter((d) => (d.source ?? "base") === book);
      } else if (fileKey === "equipment") {
        const armors = data.equipment.armors.filter(
          (a) => (a.source ?? "base") === book,
        );
        const weapons = data.equipment.weapons.filter(
          (w) => (w.source ?? "base") === book,
        );
        payload =
          book === "base"
            ? { ...data.equipment, armors, weapons }
            : { armors, weapons };
      } else {
        payload = data.tables;
      }

      const res = await fetch(`/api/packs/${book}/${fileKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || `Erreur serveur ${res.status}`);
      }

      const resJson = await res.json();
      setSaveMessage(
        `Pack ${book}/${fileKey} enregistré (+ manifeste régénéré). Backup : ${resJson.backup}`,
      );
      setTimeout(() => setSaveMessage(null), 5000);

      setDirtyPacks((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    } catch (err: unknown) {
      setErrorMessage(`Échec de sauvegarde (${key}): ${getErrorMessage(err)}`);
    } finally {
      setSavingFile(null);
    }
  };

  // Save all modified packs
  const handleSaveAll = async () => {
    for (const key of Array.from(dirtyPacks)) {
      const { book, fileKey } = parsePackKey(key);
      await handleSavePack(book, fileKey);
    }
  };

  // 5. Backups management
  const openBackups = async () => {
    setActiveView("backups");
    try {
      setLoadingBackups(true);
      const res = await fetch("/api/backups");
      const list = await res.json();
      setBackupsList(list);
    } catch (err: unknown) {
      setErrorMessage(
        `Impossible de lister les backups: ${getErrorMessage(err)}`,
      );
    } finally {
      setLoadingBackups(false);
    }
  };

  const restoreBackup = async (filename: string) => {
    if (
      !confirm(
        `Voulez-vous vraiment écraser les données actuelles par la sauvegarde "${filename}" ?`,
      )
    )
      return;
    try {
      setLoading(true);
      const res = await fetch(`/api/restore/${filename}`, { method: "POST" });
      if (!res.ok) throw new Error("Échec de la restauration");
      await loadData();
      setDirtyPacks(new Set());
      setSaveMessage(`Sauvegarde ${filename} restaurée avec succès !`);
      setTimeout(() => setSaveMessage(null), 5000);
      setActiveView("editor");
    } catch (err: unknown) {
      setErrorMessage(`Erreur de restauration: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  };

  // 6. Delete item
  const handleDeleteCurrent = () => {
    if (!data || !selectedId || selectedBook === "all") return;
    if (!confirm(`Confirmer la suppression de "${selectedId}" ?`)) return;

    if (currentCategory === "paths") {
      const target = data.paths.find((p) => p.id === selectedId);
      const next = data.paths.filter((p) => p.id !== selectedId);
      setData({ ...data, paths: next });
      markDirty(target?.source ?? selectedBook, "paths");
      if (next.length > 0) setSelectedId(next[0].id);
    } else if (currentCategory === "profiles") {
      const target = data.profiles.find((p) => p.id === selectedId);
      const next = data.profiles.filter((p) => p.id !== selectedId);
      setData({ ...data, profiles: next });
      markDirty(target?.source ?? selectedBook, "profiles");
      if (next.length > 0) setSelectedId(next[0].id);
    } else if (currentCategory === "peoples") {
      const target = data.peoples.find((p) => p.id === selectedId);
      const next = data.peoples.filter((p) => p.id !== selectedId);
      setData({ ...data, peoples: next });
      markDirty(target?.source ?? selectedBook, "peoples");
      if (next.length > 0) setSelectedId(next[0].id);
    } else if (currentCategory === "deities") {
      const target = data.deities.find((d) => d.id === selectedId);
      const next = data.deities.filter((d) => d.id !== selectedId);
      setData({ ...data, deities: next });
      markDirty(target?.source ?? selectedBook, "deities");
      if (next.length > 0) setSelectedId(next[0].id);
    } else if (currentCategory === "armors") {
      const target = data.equipment.armors.find((a) => a.id === selectedId);
      const next = data.equipment.armors.filter((a) => a.id !== selectedId);
      setData({ ...data, equipment: { ...data.equipment, armors: next } });
      markDirty(target?.source ?? selectedBook, "equipment");
      if (next.length > 0) setSelectedId(next[0].id);
    } else if (currentCategory === "weapons") {
      const target = data.equipment.weapons.find((w) => w.id === selectedId);
      const next = data.equipment.weapons.filter((w) => w.id !== selectedId);
      setData({ ...data, equipment: { ...data.equipment, weapons: next } });
      markDirty(target?.source ?? selectedBook, "equipment");
      if (next.length > 0) setSelectedId(next[0].id);
    }
  };

  // 7. Add new item
  const handleAddNew = () => {
    if (!data || selectedBook === "all") return;
    const book = selectedBook;
    const newId = `nouveau-${Date.now().toString(36)}`;

    if (currentCategory === "paths") {
      const newPath: PathData = {
        id: newId,
        name: "Nouvelle Voie",
        type: "profile",
        source: book,
        ranks: [1, 2, 3, 4, 5].map((r) => ({
          rank: r,
          title: `Capacité ${r}`,
          actionType: "Action",
          isSpell: false,
          description: "",
        })),
      };
      setData({ ...data, paths: [newPath, ...data.paths] });
      setSelectedId(newId);
      markDirty(book, "paths");
    } else if (currentCategory === "profiles") {
      const newProfile: ProfileData = {
        id: newId,
        name: "Nouveau Profil",
        family: "Combattants",
        source: book,
        tagline: "",
        primaryStats: ["FOR", "CON"],
        description: "",
        weaponsAndArmor: "",
        startingEquipment: "",
        paths: [],
      };
      setData({ ...data, profiles: [newProfile, ...data.profiles] });
      setSelectedId(newId);
      markDirty(book, "profiles");
    } else if (currentCategory === "peoples") {
      const newPeople: PeopleData = {
        id: newId,
        name: "Nouveau Peuple",
        source: book,
        description: "",
        reperes: "",
        startingAge: "18 ans",
        lifeExpectancy: "80 ans",
        heightRange: "1m70",
        weightRange: "70 kg",
        physicalTraits: "",
        defaultLanguages: "Commun",
        racialPathId: null,
        names: { masculine: [], feminine: [], namingTip: "" },
      };
      setData({ ...data, peoples: [newPeople, ...data.peoples] });
      setSelectedId(newId);
      markDirty(book, "peoples");
    } else if (currentCategory === "deities") {
      const newDeity: DeityData = {
        id: newId,
        name: "Nouvelle Divinité",
        source: book,
        alignmentGroup: book === "atlas" ? "evil" : "protective",
        domainTitle: "",
        symbolDesc: "",
        sacredWeapon: "",
        sacredWeaponIds: [],
        domainPathId: null,
        divineAbility: { sourcePathId: null, rank: 1 },
      };
      setData({ ...data, deities: [newDeity, ...data.deities] });
      setSelectedId(newId);
      markDirty(book, "deities");
    } else if (currentCategory === "armors") {
      const newArmor: ArmorItem = {
        id: newId,
        name: "Nouvelle Armure",
        def: 2,
        maxAgi: null,
        price: "10 pa",
        type: "armor",
        source: book,
      };
      setData({
        ...data,
        equipment: {
          ...data.equipment,
          armors: [newArmor, ...data.equipment.armors],
        },
      });
      setSelectedId(newId);
      markDirty(book, "equipment");
    } else if (currentCategory === "weapons") {
      const newWeapon: WeaponItem = {
        id: newId,
        name: "Nouvelle Arme",
        category: "contact",
        damage: "1d6",
        maxDamageDice: 6,
        critMin: 20,
        damageType: "contondant",
        range: "Contact",
        hands: 1,
        tags: [],
        notes: "",
        source: book,
      };
      setData({
        ...data,
        equipment: {
          ...data.equipment,
          weapons: [newWeapon, ...data.equipment.weapons],
        },
      });
      setSelectedId(newId);
      markDirty(book, "equipment");
    }
  };

  // Filtered by selected book helper
  const matchesBook = useCallback(
    (source?: string) =>
      selectedBook === "all" || (source ?? "base") === selectedBook,
    [selectedBook],
  );

  // Helper counts (scoped to selected book)
  const counts: Record<Category, number> = {
    paths: (data?.paths || []).filter((x) => matchesBook(x.source)).length,
    profiles: (data?.profiles || []).filter((x) => matchesBook(x.source))
      .length,
    peoples: (data?.peoples || []).filter((x) => matchesBook(x.source)).length,
    deities: (data?.deities || []).filter((x) => matchesBook(x.source)).length,
    armors: (data?.equipment?.armors || []).filter((x) => matchesBook(x.source))
      .length,
    weapons: (data?.equipment?.weapons || []).filter((x) =>
      matchesBook(x.source),
    ).length,
    tables:
      selectedBook === "all" || selectedBook === "base"
        ? data?.tables
          ? Object.keys(data.tables).length
          : 0
        : 0,
  };

  // Filtered sidebar items
  const sidebarItems = useMemo(() => {
    if (!data) return [];
    const q = search.toLowerCase().trim();

    if (currentCategory === "paths") {
      const sourceLabels: Record<BookSource, string> = {
        base: "Base",
        compagnon: "Compagnon",
        atlas: "Atlas",
        couronne: "Couronne",
      };
      const sourceSearchTerms: Record<BookSource, string> = {
        base: "livre de base",
        compagnon: "compagnon",
        atlas: "atlas d'osgild",
        couronne: "couronne cité franche",
      };
      return (data.paths || [])
        .filter((p) => {
          if (!matchesBook(p.source)) return false;
          if (!q) return true;
          const src = p.source || "base";
          return (
            p.name.toLowerCase().includes(q) ||
            p.id.toLowerCase().includes(q) ||
            p.type.toLowerCase().includes(q) ||
            (p.owner?.toLowerCase().includes(q) ?? false) ||
            (p.familyRestriction?.toLowerCase().includes(q) ?? false) ||
            src.includes(q) ||
            sourceSearchTerms[src].includes(q)
          );
        })
        .map((p) => {
          const src = p.source || "base";
          const contextLabel = p.owner || p.familyRestriction || p.deity;
          const subtitle = contextLabel
            ? `${contextLabel} • ${sourceLabels[src]}`
            : sourceLabels[src];
          return { id: p.id, name: p.name, subtitle, badge: p.type };
        });
    }
    if (currentCategory === "profiles") {
      const profileFamilies = data.tables?.profileFamilies as
        | Record<string, { hd?: string }>
        | undefined;
      return (data.profiles || [])
        .filter(
          (p) =>
            matchesBook(p.source) &&
            (!q ||
              p.name.toLowerCase().includes(q) ||
              p.id.toLowerCase().includes(q)),
        )
        .map((p) => ({
          id: p.id,
          name: p.name,
          subtitle: `${p.family ?? "Au choix"} • ${p.source}`,
          badge: p.family ? (profileFamilies?.[p.family]?.hd ?? "—") : "var.",
        }));
    }
    if (currentCategory === "peoples") {
      return (data.peoples || [])
        .filter(
          (p) =>
            matchesBook(p.source) &&
            (!q ||
              p.name.toLowerCase().includes(q) ||
              p.id.toLowerCase().includes(q)),
        )
        .map((p) => ({
          id: p.id,
          name: p.name,
          subtitle: p.racialPathId || "Sans voie raciale",
          badge: p.source,
        }));
    }
    if (currentCategory === "deities") {
      return (data.deities || [])
        .filter(
          (d) =>
            matchesBook(d.source) &&
            (!q ||
              d.name.toLowerCase().includes(q) ||
              d.id.toLowerCase().includes(q) ||
              d.domainTitle.toLowerCase().includes(q)),
        )
        .map((d) => ({
          id: d.id,
          name: d.name,
          subtitle: `${d.alignmentGroup === "evil" ? "Maléfique/discrète" : "Protectrice"} • ${d.source}`,
          badge: d.source,
        }));
    }
    if (currentCategory === "armors") {
      return (data.equipment?.armors || [])
        .filter(
          (a) =>
            matchesBook(a.source) &&
            (!q ||
              a.name.toLowerCase().includes(q) ||
              a.id.toLowerCase().includes(q)),
        )
        .map((a) => ({
          id: a.id,
          name: a.name,
          subtitle: `+${a.def} DEF • ${a.price}`,
          badge: a.type,
        }));
    }
    if (currentCategory === "weapons") {
      return (data.equipment?.weapons || [])
        .filter(
          (w) =>
            matchesBook(w.source) &&
            (!q ||
              w.name.toLowerCase().includes(q) ||
              w.id.toLowerCase().includes(q)),
        )
        .map((w) => ({
          id: w.id,
          name: w.name,
          subtitle: `${w.damage} • ${w.category}`,
          badge: `${w.hands}M`,
        }));
    }
    if (currentCategory === "tables") {
      if (selectedBook !== "all" && selectedBook !== "base") return [];
      return [
        {
          id: "tables-root",
          name: "base/tables.json",
          subtitle: "Tables de référence globales",
          badge: "JSON",
        },
      ];
    }
    return [];
  }, [data, currentCategory, search, matchesBook, selectedBook]);

  if (loading && !data) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-stone-950 text-stone-200 space-y-4">
        <Loader2 className="w-10 h-10 animate-spin text-amber-500" />
        <h2 className="text-xl font-bold font-serif">
          Chargement des Données COF2...
        </h2>
        <p className="text-stone-400 text-sm">
          Lecture des fichiers JSON dans src/data/...
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-stone-950 text-stone-200 space-y-4 p-6">
        <AlertCircle className="w-12 h-12 text-red-500" />
        <h2 className="text-xl font-bold">Erreur de chargement</h2>
        <p className="text-red-400 text-sm">{errorMessage}</p>
        <button
          type="button"
          onClick={loadData}
          className="px-4 py-2 bg-amber-600 rounded-sm text-stone-950 font-bold"
        >
          Réessayer
        </button>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-stone-950 text-stone-100 overflow-hidden font-sans">
      {/* Top Navbar */}
      <header className="h-14 border-b border-stone-800 bg-stone-900/90 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-xl">📜</span>
          <div>
            <h1 className="text-sm font-bold font-serif tracking-wider text-amber-400 flex items-center gap-2">
              COF2 DATA EDITOR{" "}
              <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-amber-950 border border-amber-800 text-amber-300 font-mono">
                DEV ONLY
              </span>
            </h1>
          </div>
        </div>

        {/* Status messages */}
        {saveMessage && (
          <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-950/70 border border-emerald-800/60 px-3 py-1 rounded-full animate-fade-in">
            <CheckCircle className="w-3.5 h-3.5" />
            <span>{saveMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div className="flex items-center gap-2 text-xs text-red-400 bg-red-950/70 border border-red-800/60 px-3 py-1 rounded-full">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Actions buttons */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() =>
              setActiveView(activeView === "audit" ? "editor" : "audit")
            }
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              auditIssues.length > 0
                ? "bg-amber-950/70 border border-amber-800/80 text-amber-300 hover:bg-amber-900/70"
                : "bg-stone-800 text-stone-300 hover:bg-stone-700"
            }`}
          >
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <span>Audit ({auditIssues.length})</span>
          </button>

          <button
            type="button"
            onClick={openBackups}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 text-stone-300 hover:bg-stone-700 text-xs font-semibold transition-colors"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Sauvegardes</span>
          </button>

          {dirtyPacks.size > 0 && (
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={savingFile !== null}
              className="flex items-center gap-2 px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 text-xs font-bold shadow-md transition-colors disabled:opacity-50"
            >
              {savingFile ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Sauvegarder ({dirtyPacks.size})</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Body */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar */}
        <Sidebar
          selectedBook={selectedBook}
          onSelectBook={(book) => {
            setSelectedBook(book);
            setActiveView("editor");
          }}
          currentCategory={currentCategory}
          onSelectCategory={(cat) => {
            setCurrentCategory(cat);
            setActiveView("editor");
            const items =
              cat === "paths"
                ? data.paths.filter((x) => matchesBook(x.source))
                : cat === "profiles"
                  ? data.profiles.filter((x) => matchesBook(x.source))
                  : cat === "peoples"
                    ? data.peoples.filter((x) => matchesBook(x.source))
                    : cat === "deities"
                      ? data.deities.filter((x) => matchesBook(x.source))
                      : cat === "armors"
                        ? data.equipment.armors.filter((x) =>
                            matchesBook(x.source),
                          )
                        : cat === "weapons"
                          ? data.equipment.weapons.filter((x) =>
                              matchesBook(x.source),
                            )
                          : [];
            if (items && items.length > 0) setSelectedId(items[0].id);
          }}
          items={sidebarItems}
          selectedId={selectedId}
          onSelectItem={(id) => {
            setSelectedId(id);
            setActiveView("editor");
          }}
          onAddNew={handleAddNew}
          search={search}
          onSearchChange={setSearch}
          counts={counts}
        />

        {/* Center / Form / Audit View */}
        <main className="flex-1 bg-stone-950 overflow-y-auto p-6">
          {activeView === "audit" ? (
            <AuditDashboard
              issues={auditIssues}
              onSelectTarget={(cat, targetId) => {
                if (cat === "equipment") {
                  const isArmor = data.equipment.armors.some(
                    (a) => a.id === targetId,
                  );
                  setCurrentCategory(isArmor ? "armors" : "weapons");
                } else {
                  setCurrentCategory(cat);
                }
                setSelectedId(targetId);
                setActiveView("editor");
              }}
            />
          ) : activeView === "backups" ? (
            <div className="max-w-4xl mx-auto space-y-6">
              <div className="flex items-center justify-between border-b border-stone-800 pb-4">
                <div>
                  <h2 className="text-xl font-bold font-serif text-amber-400 flex items-center gap-2">
                    <Archive className="w-5 h-5" /> Historique des Sauvegardes
                    (.bak)
                  </h2>
                  <p className="text-stone-400 text-xs mt-1">
                    Chaque écriture crée automatiquement un instantané horodaté.
                    Vous pouvez restaurer un fichier antérieur à tout moment.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView("editor")}
                  className="px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 rounded-sm text-xs"
                >
                  Fermer
                </button>
              </div>

              {loadingBackups ? (
                <div className="p-8 text-center text-stone-400">
                  Chargement des sauvegardes...
                </div>
              ) : backupsList.length === 0 ? (
                <div className="p-8 text-center bg-stone-900/40 border border-stone-800 rounded-xl text-stone-500 text-sm">
                  Aucun fichier de sauvegarde pour le moment.
                </div>
              ) : (
                <div className="divide-y divide-stone-800 border border-stone-800 rounded-xl bg-stone-900/40 overflow-hidden">
                  {backupsList.map((b) => (
                    <div
                      key={b.filename}
                      className="p-3.5 flex items-center justify-between hover:bg-stone-900 transition-colors"
                    >
                      <div>
                        <div className="font-mono text-xs font-semibold text-stone-200">
                          {b.filename}
                        </div>
                        <div className="text-[11px] text-stone-500 mt-0.5">
                          {new Date(b.createdAt).toLocaleString()} •{" "}
                          {(b.size / 1024).toFixed(1)} Ko
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => restoreBackup(b.filename)}
                        className="flex items-center gap-1.5 px-3 py-1 bg-amber-950/60 border border-amber-800 text-amber-300 hover:bg-amber-900/60 rounded-sm text-xs transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Restaurer
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            (() => {
              const fileKey: DataFileKey =
                currentCategory === "armors" || currentCategory === "weapons"
                  ? "equipment"
                  : currentCategory;
              const isReadOnly = selectedBook === "all";
              const activeItemBook: BookSource =
                selectedBook !== "all"
                  ? selectedBook
                  : currentCategory === "paths"
                    ? ((data.paths.find((p) => p.id === selectedId)?.source ??
                        "base") as BookSource)
                    : currentCategory === "profiles"
                      ? (data.profiles.find((p) => p.id === selectedId)
                          ?.source ?? "base")
                      : currentCategory === "peoples"
                        ? (data.peoples.find((p) => p.id === selectedId)
                            ?.source ?? "base")
                        : currentCategory === "deities"
                          ? (data.deities.find((d) => d.id === selectedId)
                              ?.source ?? "base")
                          : currentCategory === "armors"
                            ? (data.equipment.armors.find(
                                (a) => a.id === selectedId,
                              )?.source ?? "base")
                            : currentCategory === "weapons"
                              ? (data.equipment.weapons.find(
                                  (w) => w.id === selectedId,
                                )?.source ?? "base")
                              : "base";
              const pathLabel =
                currentCategory === "paths"
                  ? `${activeItemBook}/paths/<type>.json`
                  : `${activeItemBook}/${fileKey}.json`;

              return (
                <div className="space-y-4">
                  {/* Read-only banner in "all" mode */}
                  {isReadOnly && (
                    <div className="max-w-4xl flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-stone-900 border border-stone-700 text-xs text-stone-300">
                      <span className="flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        Vue globale en lecture seule (sélectionnez un livre pour
                        éditer ou auditer librement).
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedBook(activeItemBook)}
                        className="px-2.5 py-1 rounded-sm bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold shrink-0"
                      >
                        Éditer dans {activeItemBook}
                      </button>
                    </div>
                  )}

                  {/* Header of the Form */}
                  <div className="flex items-center justify-between border-b border-stone-800 pb-3 max-w-4xl">
                    <div className="text-xs text-stone-400">
                      {isReadOnly ? "Lecture" : "Édition en direct"} • Pack :{" "}
                      <span className="text-amber-400 font-mono">
                        src/data/{pathLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {!isReadOnly && currentCategory !== "tables" && (
                        <button
                          type="button"
                          onClick={handleDeleteCurrent}
                          className="flex items-center gap-1 px-2.5 py-1 text-xs text-red-400 hover:text-red-300 hover:bg-red-950/50 rounded-sm transition-colors"
                          title="Supprimer cet élément"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Supprimer
                        </button>
                      )}
                      {!isReadOnly &&
                        (currentCategory !== "tables" ||
                          selectedBook === "base") && (
                          <button
                            type="button"
                            onClick={() => {
                              void handleSavePack(selectedBook, fileKey);
                            }}
                            disabled={savingFile !== null}
                            className="flex items-center gap-1.5 px-3 py-1 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs rounded-sm transition-colors disabled:opacity-50"
                          >
                            {savingFile ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Save className="w-3.5 h-3.5" />
                            )}
                            Enregistrer ce pack
                          </button>
                        )}
                    </div>
                  </div>

                  {/* Form Renderers */}
                  <fieldset
                    disabled={isReadOnly}
                    className={
                      isReadOnly
                        ? "opacity-90 pointer-events-none select-text"
                        : ""
                    }
                  >
                    {currentCategory === "paths" &&
                      (() => {
                        const scoped = data.paths.filter((p) =>
                          matchesBook(p.source),
                        );
                        const currentPath =
                          scoped.find((p) => p.id === selectedId) || scoped[0];
                        if (!currentPath) return null;
                        return (
                          <PathForm
                            path={currentPath}
                            allWeapons={data.equipment.weapons}
                            onChange={(updated) => {
                              const prevBook = currentPath.source ?? "base";
                              const nextBook = updated.source ?? prevBook;
                              const next = data.paths.map((p) =>
                                p.id === currentPath.id ? updated : p,
                              );
                              setData({ ...data, paths: next });
                              if (updated.id !== currentPath.id)
                                setSelectedId(updated.id);
                              markDirty(prevBook, "paths");
                              if (nextBook !== prevBook)
                                markDirty(nextBook, "paths");
                            }}
                          />
                        );
                      })()}

                    {currentCategory === "profiles" &&
                      (() => {
                        const scoped = data.profiles.filter((p) =>
                          matchesBook(p.source),
                        );
                        const currentProfile =
                          scoped.find((p) => p.id === selectedId) || scoped[0];
                        if (!currentProfile) return null;
                        return (
                          <ProfileForm
                            profile={currentProfile}
                            allPaths={data.paths}
                            allArmors={data.equipment.armors}
                            allWeapons={data.equipment.weapons}
                            onChange={(updated) => {
                              const prevBook = currentProfile.source ?? "base";
                              const nextBook = updated.source ?? prevBook;
                              const next = data.profiles.map((p) =>
                                p.id === currentProfile.id ? updated : p,
                              );
                              setData({ ...data, profiles: next });
                              if (updated.id !== currentProfile.id)
                                setSelectedId(updated.id);
                              markDirty(prevBook, "profiles");
                              if (nextBook !== prevBook)
                                markDirty(nextBook, "profiles");
                            }}
                          />
                        );
                      })()}

                    {currentCategory === "peoples" &&
                      (() => {
                        const scoped = data.peoples.filter((p) =>
                          matchesBook(p.source),
                        );
                        const currentPeople =
                          scoped.find((p) => p.id === selectedId) || scoped[0];
                        if (!currentPeople) return null;
                        return (
                          <PeopleForm
                            people={currentPeople}
                            allPaths={data.paths}
                            allArmors={data.equipment.armors}
                            allWeapons={data.equipment.weapons}
                            onChange={(updated) => {
                              const prevBook = currentPeople.source ?? "base";
                              const nextBook = updated.source ?? prevBook;
                              const next = data.peoples.map((p) =>
                                p.id === currentPeople.id ? updated : p,
                              );
                              setData({ ...data, peoples: next });
                              if (updated.id !== currentPeople.id)
                                setSelectedId(updated.id);
                              markDirty(prevBook, "peoples");
                              if (nextBook !== prevBook)
                                markDirty(nextBook, "peoples");
                            }}
                          />
                        );
                      })()}

                    {currentCategory === "deities" &&
                      (() => {
                        const scoped = data.deities.filter((d) =>
                          matchesBook(d.source),
                        );
                        const currentDeity =
                          scoped.find((d) => d.id === selectedId) || scoped[0];
                        if (!currentDeity) return null;
                        return (
                          <DeityForm
                            deity={currentDeity}
                            allPaths={data.paths}
                            allWeapons={data.equipment.weapons}
                            onChange={(updated) => {
                              const prevBook = currentDeity.source ?? "base";
                              const nextBook = updated.source ?? prevBook;
                              const next = data.deities.map((d) =>
                                d.id === currentDeity.id ? updated : d,
                              );
                              setData({ ...data, deities: next });
                              if (updated.id !== currentDeity.id)
                                setSelectedId(updated.id);
                              markDirty(prevBook, "deities");
                              if (nextBook !== prevBook)
                                markDirty(nextBook, "deities");
                            }}
                          />
                        );
                      })()}

                    {(currentCategory === "armors" ||
                      currentCategory === "weapons") && (
                      <EquipmentForm
                        equipment={data.equipment}
                        selectedSubId={selectedId}
                        selectedSubType={
                          currentCategory === "armors" ? "armor" : "weapon"
                        }
                        onChange={(updated) => {
                          setData({ ...data, equipment: updated });
                          markDirty(
                            selectedBook === "all" ? "base" : selectedBook,
                            "equipment",
                          );
                        }}
                      />
                    )}

                    {currentCategory === "tables" &&
                      (selectedBook === "all" || selectedBook === "base" ? (
                        <TablesForm
                          tables={data.tables}
                          onChange={(updated) => {
                            setData({ ...data, tables: updated });
                            markDirty("base", "tables");
                          }}
                        />
                      ) : (
                        <div className="max-w-4xl p-6 rounded-xl border border-stone-800 bg-stone-900/40 text-xs text-stone-400">
                          Les tables de référence globales appartiennent au
                          livre <span className="font-mono">base</span>.
                        </div>
                      ))}
                  </fieldset>
                </div>
              );
            })()
          )}
        </main>
      </div>
    </div>
  );
};
