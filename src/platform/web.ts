import type {
  AcquiredAbility,
  BookChallengeAnswer,
  BookChallengeQuestion,
  BookChallengeVerification,
  CharacterRecord,
  ComputedCharacterSheet,
  DefaultEquipmentResult,
  EligibilityCheck,
  EquipmentOptionsResult,
  ExtensionBookId,
  HumanDiversityChoice,
  IpcError,
  LevelProgressionStep,
  LevelUpContext,
  LevelUpHpGainResult,
  LoadedCharacterResult,
  PointBuyEvaluation,
  ResolvedExternalGrant,
  ResolvedHumanDiversity,
  Result,
  StatBlock,
  UnlockedBooksState,
  ValidationResult,
  WizardValidationState,
} from "../bindings";
import {
  BOOK_UNLOCKS_STORAGE_KEY,
  parseUnlockedBooks,
} from "../config/sourceBooks";
import {
  isCompendiumBookLoaded,
  mergeCompendiumPack,
} from "../engine/compendium/data";
import { detectRequiredBooksFromRawJson } from "../engine/compendium/manifest";
import type { CompendiumBookPack } from "../engine/compendium/packs/types";
import type {
  MenuActionType,
  PlatformAdapter,
  PlatformCommands,
} from "./types";
import {
  copyTextToClipboardWeb,
  loadCharacterFileWeb,
  pickPortraitImageFileWeb,
  printCharacterSheetWeb,
  saveCharacterFileWeb,
} from "./webFileIo";

type WasmModule = typeof import("@cof2-wasm");

let wasmPromise: Promise<WasmModule> | null = null;
const registeredWasmBooks = new Set<ExtensionBookId>();
const inFlightPacks = new Map<ExtensionBookId, Promise<void>>();

async function loadDynamicBookPack(
  book: ExtensionBookId,
): Promise<CompendiumBookPack> {
  if (book === "compagnon") {
    const mod = await import("../engine/compendium/packs/compagnon");
    return mod.COMPAGNON_PACK;
  }
  if (book === "couronne") {
    const mod = await import("../engine/compendium/packs/couronne");
    return mod.COURONNE_PACK;
  }
  const mod = await import("../engine/compendium/packs/atlas");
  return mod.ATLAS_PACK;
}

/**
 * Charge dynamiquement (et une seule fois par livre) les chunks JS d'extension demandés
 * puis les injecte à la fois dans le compendium frontend et dans le moteur WebAssembly.
 */
export async function ensureBookPacksLoaded(
  books: readonly ExtensionBookId[],
): Promise<void> {
  const unique = Array.from(new Set(books));
  const pending: Promise<void>[] = [];

  for (const book of unique) {
    if (isCompendiumBookLoaded(book) && registeredWasmBooks.has(book)) {
      continue;
    }
    const existing = inFlightPacks.get(book);
    if (existing) {
      pending.push(existing);
      continue;
    }
    const task = (async () => {
      const pack = await loadDynamicBookPack(book);
      mergeCompendiumPack(book, pack);
      const wasm = await ensureWasmReady();
      const res = parseResult<null>(
        wasm.register_book_pack(JSON.stringify(book), JSON.stringify(pack)),
      );
      if (res.status === "error") {
        throw new Error(formatIpcErrorMessage(res.error));
      }
      registeredWasmBooks.add(book);
    })().finally(() => {
      inFlightPacks.delete(book);
    });
    inFlightPacks.set(book, task);
    pending.push(task);
  }

  if (pending.length > 0) {
    await Promise.all(pending);
  }
}

async function ensureWasmReady(): Promise<WasmModule> {
  if (!wasmPromise) {
    wasmPromise = (async () => {
      const mod = await import("@cof2-wasm");
      await mod.default();
      return mod;
    })().catch((err) => {
      // Autorise une nouvelle tentative si le chargement réseau a échoué.
      wasmPromise = null;
      throw err;
    });
  }
  const mod = await wasmPromise;
  mod.sync_clock(Date.now());
  return mod;
}

function formatIpcErrorMessage(err: IpcError): string {
  if (err.kind === "Cancelled") return "Annulé";
  return err.message;
}

function parseResult<T>(rawJson: string): Result<T, IpcError> {
  return JSON.parse(rawJson) as Result<T, IpcError>;
}

function unwrapInfallible<T>(rawJson: string): T {
  const parsed = parseResult<T>(rawJson);
  if (parsed.status === "ok") {
    return parsed.data;
  }
  throw new Error(formatIpcErrorMessage(parsed.error));
}

export const isDesktop = false;

export const commands: PlatformCommands = {
  async createDefaultCharacter(): Promise<CharacterRecord> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<CharacterRecord>(wasm.create_default_character());
  },

  async createBlankWizardCharacter(): Promise<CharacterRecord> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<CharacterRecord>(
      wasm.create_blank_wizard_character(),
    );
  },

  async applyRacialDefaultsCharacter(
    record: CharacterRecord,
    peopleId: string,
    chosenRacialPathId: string | null,
    preserveEmptyChoices: boolean,
  ): Promise<CharacterRecord> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<CharacterRecord>(
      wasm.apply_racial_defaults_character(
        JSON.stringify(record),
        peopleId,
        chosenRacialPathId,
        preserveEmptyChoices,
      ),
    );
  },

  async evaluatePointBuy(baseStats: StatBlock): Promise<PointBuyEvaluation> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<PointBuyEvaluation>(
      wasm.evaluate_point_buy(JSON.stringify(baseStats)),
    );
  },

  async detectStatArrayPreset(baseStats: StatBlock): Promise<string> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<string>(
      wasm.detect_stat_array_preset(JSON.stringify(baseStats)),
    );
  },

  async resolveHumanDiversityChoice(
    choice: HumanDiversityChoice | null,
  ): Promise<ResolvedHumanDiversity | null> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<ResolvedHumanDiversity | null>(
      wasm.resolve_human_diversity_choice(
        choice ? JSON.stringify(choice) : null,
      ),
    );
  },

  async getEquipmentOptionsCharacter(
    record: CharacterRecord,
  ): Promise<EquipmentOptionsResult> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<EquipmentOptionsResult>(
      wasm.get_equipment_options_character(JSON.stringify(record)),
    );
  },

  async getDefaultEquipmentCharacter(
    profileId: string,
    peopleId: string,
  ): Promise<DefaultEquipmentResult> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<DefaultEquipmentResult>(
      wasm.get_default_equipment_character(profileId, peopleId),
    );
  },

  async sanitizeEquipmentCharacter(
    record: CharacterRecord,
  ): Promise<CharacterRecord> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<CharacterRecord>(
      wasm.sanitize_equipment_character(JSON.stringify(record)),
    );
  },

  async sanitizeWizardPathsCharacter(
    record: CharacterRecord,
  ): Promise<CharacterRecord> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<CharacterRecord>(
      wasm.sanitize_wizard_paths_character(JSON.stringify(record)),
    );
  },

  async selectProfileWithDefaultsCharacter(
    record: CharacterRecord,
    profileId: string,
  ): Promise<CharacterRecord> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<CharacterRecord>(
      wasm.select_profile_with_defaults_character(
        JSON.stringify(record),
        profileId,
      ),
    );
  },

  async toggleWizardProfilePathCharacter(
    record: CharacterRecord,
    pathId: string,
  ): Promise<CharacterRecord> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<CharacterRecord>(
      wasm.toggle_wizard_profile_path_character(JSON.stringify(record), pathId),
    );
  },

  async autoAssignStatArrayCharacter(
    record: CharacterRecord,
    presetId: string,
  ): Promise<CharacterRecord> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<CharacterRecord>(
      wasm.auto_assign_stat_array_character(JSON.stringify(record), presetId),
    );
  },

  async getLevelUpContextCharacter(
    record: CharacterRecord,
    targetLevel: number,
  ): Promise<LevelUpContext> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<LevelUpContext>(
      wasm.get_level_up_context_character(JSON.stringify(record), targetLevel),
    );
  },

  async calculateLevelUpHpGainCharacter(
    record: CharacterRecord,
    newlyAcquiredRanks: AcquiredAbility[],
    pendingHalfHp: boolean,
  ): Promise<Result<LevelUpHpGainResult, IpcError>> {
    const wasm = await ensureWasmReady();
    return parseResult<LevelUpHpGainResult>(
      wasm.calculate_level_up_hp_gain_character(
        JSON.stringify(record),
        JSON.stringify(newlyAcquiredRanks),
        pendingHalfHp,
      ),
    );
  },

  async calculateArmorSpellManaCostCharacter(
    record: CharacterRecord,
    pathId: string,
    rank: number,
  ): Promise<number> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<number>(
      wasm.calculate_armor_spell_mana_cost_character(
        JSON.stringify(record),
        pathId,
        rank,
      ),
    );
  },

  async checkHybridPathEligibility(
    record: CharacterRecord,
    candidatePathId: string | null,
  ): Promise<EligibilityCheck> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<EligibilityCheck>(
      wasm.check_hybrid_path_eligibility(
        JSON.stringify(record),
        candidatePathId,
      ),
    );
  },

  async validateWizardStateCharacter(
    record: CharacterRecord,
    step: number,
  ): Promise<WizardValidationState> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<WizardValidationState>(
      wasm.validate_wizard_state_character(JSON.stringify(record), step),
    );
  },

  async resolveExternalGrantsCharacter(
    record: CharacterRecord,
  ): Promise<ResolvedExternalGrant[]> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<ResolvedExternalGrant[]>(
      wasm.resolve_external_grants_character(JSON.stringify(record)),
    );
  },

  async validateCharacter(
    rawJson: string,
  ): Promise<Result<ValidationResult, IpcError>> {
    const required = detectRequiredBooksFromRawJson(rawJson);
    if (required.length > 0) {
      await ensureBookPacksLoaded(required);
    }
    const wasm = await ensureWasmReady();
    return parseResult<ValidationResult>(wasm.validate_character(rawJson));
  },

  async computeCharacter(
    record: CharacterRecord,
  ): Promise<Result<ComputedCharacterSheet, IpcError>> {
    const wasm = await ensureWasmReady();
    return parseResult<ComputedCharacterSheet>(
      wasm.compute_character(JSON.stringify(record)),
    );
  },

  async applyLevelUpCharacter(
    record: CharacterRecord,
    step: LevelProgressionStep,
  ): Promise<Result<ComputedCharacterSheet, IpcError>> {
    const wasm = await ensureWasmReady();
    return parseResult<ComputedCharacterSheet>(
      wasm.apply_level_up_character(
        JSON.stringify(record),
        JSON.stringify(step),
      ),
    );
  },

  async rollbackCharacterLevel(
    record: CharacterRecord,
    targetLevel: number,
  ): Promise<Result<ComputedCharacterSheet, IpcError>> {
    const wasm = await ensureWasmReady();
    return parseResult<ComputedCharacterSheet>(
      wasm.rollback_character_level(JSON.stringify(record), targetLevel),
    );
  },

  async upgradeCharacterPeopleRevision(
    record: CharacterRecord,
    keepRacialPath: boolean,
  ): Promise<Result<ComputedCharacterSheet, IpcError>> {
    const wasm = await ensureWasmReady();
    return parseResult<ComputedCharacterSheet>(
      wasm.upgrade_character_people_revision(
        JSON.stringify(record),
        keepRacialPath,
      ),
    );
  },

  async getBookChallengeQuestions(
    book: ExtensionBookId,
  ): Promise<BookChallengeQuestion[]> {
    const wasm = await ensureWasmReady();
    return unwrapInfallible<BookChallengeQuestion[]>(
      wasm.get_book_challenge_questions(JSON.stringify(book)),
    );
  },

  async verifyBookChallenge(
    book: ExtensionBookId,
    answers: BookChallengeAnswer[],
  ): Promise<BookChallengeVerification> {
    const wasm = await ensureWasmReady();
    const result = unwrapInfallible<BookChallengeVerification>(
      wasm.verify_book_challenge(JSON.stringify(book), JSON.stringify(answers)),
    );
    if (result.valid) {
      await ensureBookPacksLoaded([book]);
    }
    return result;
  },

  async getUnlockedBooks(): Promise<UnlockedBooksState> {
    try {
      return parseUnlockedBooks(localStorage.getItem(BOOK_UNLOCKS_STORAGE_KEY));
    } catch {
      return { atlas: false, compagnon: false, couronne: false };
    }
  },

  saveCharacterFile(
    record: CharacterRecord,
    defaultFilename: string,
  ): Promise<Result<string, IpcError>> {
    return saveCharacterFileWeb(record, defaultFilename);
  },

  loadCharacterFile(): Promise<Result<LoadedCharacterResult, IpcError>> {
    return loadCharacterFileWeb({
      validateCharacter: (rawJson) => commands.validateCharacter(rawJson),
      computeCharacter: (record) => commands.computeCharacter(record),
    });
  },

  printCharacterSheet(): Promise<Result<null, IpcError>> {
    return printCharacterSheetWeb();
  },

  async copyCharacterJsonToClipboard(
    record: CharacterRecord,
  ): Promise<Result<null, IpcError>> {
    const wasm = await ensureWasmReady();
    const serialized = parseResult<string>(
      wasm.serialize_character_for_clipboard(JSON.stringify(record)),
    );
    if (serialized.status === "error") {
      return serialized;
    }
    return copyTextToClipboardWeb(serialized.data);
  },

  async encodePortraitWebp(
    rgbaBase64: string,
    width: number,
    height: number,
  ): Promise<Result<string, IpcError>> {
    const wasm = await ensureWasmReady();
    return parseResult<string>(
      wasm.encode_portrait_webp(rgbaBase64, width, height),
    );
  },

  pickPortraitImageFile(): Promise<Result<string, IpcError>> {
    return pickPortraitImageFileWeb({
      validateSourceBytes: async (bytes, mime) => {
        const wasm = await ensureWasmReady();
        return parseResult<null>(
          wasm.validate_portrait_source_image(bytes, mime),
        );
      },
    });
  },
};

export function subscribeMenuActions(
  _handler: (action: MenuActionType) => void,
): () => void {
  return () => {};
}

export const platform: PlatformAdapter = {
  isDesktop,
  commands,
  ensureBookPacksLoaded,
  subscribeMenuActions,
};
