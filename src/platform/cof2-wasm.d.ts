declare module "@cof2-wasm" {
  export default function init(moduleOrPath?: unknown): Promise<unknown>;

  export function sync_clock(nowMs: number): void;
  export function create_default_character(): string;
  export function create_blank_wizard_character(): string;
  export function apply_racial_defaults_character(
    recordJson: string,
    peopleId: string,
    chosenRacialPathId: string | null | undefined,
    preserveEmptyChoices: boolean,
  ): string;
  export function evaluate_point_buy(baseStatsJson: string): string;
  export function detect_stat_array_preset(baseStatsJson: string): string;
  export function resolve_human_diversity_choice(
    choiceJson: string | null | undefined,
  ): string;
  export function get_equipment_options_character(recordJson: string): string;
  export function get_default_equipment_character(
    profileId: string,
    peopleId: string,
  ): string;
  export function sanitize_equipment_character(recordJson: string): string;
  export function sanitize_wizard_paths_character(recordJson: string): string;
  export function select_profile_with_defaults_character(
    recordJson: string,
    profileId: string,
  ): string;
  export function toggle_wizard_profile_path_character(
    recordJson: string,
    pathId: string,
  ): string;
  export function auto_assign_stat_array_character(
    recordJson: string,
    presetId: string,
  ): string;
  export function validate_wizard_state_character(
    recordJson: string,
    step: number,
  ): string;
  export function resolve_external_grants_character(recordJson: string): string;

  export function get_level_up_context_character(
    recordJson: string,
    targetLevel: number,
  ): string;
  export function calculate_level_up_hp_gain_character(
    recordJson: string,
    newlyAcquiredRanksJson: string,
    pendingHalfHp: boolean,
  ): string;
  export function calculate_armor_spell_mana_cost_character(
    recordJson: string,
    pathId: string,
    rank: number,
  ): string;
  export function check_hybrid_path_eligibility(
    recordJson: string,
    candidatePathId: string | null | undefined,
  ): string;
  export function validate_character(rawJson: string): string;
  export function compute_character(recordJson: string): string;
  export function apply_level_up_character(
    recordJson: string,
    stepJson: string,
  ): string;
  export function rollback_character_level(
    recordJson: string,
    targetLevel: number,
  ): string;
  export function upgrade_character_people_revision(
    recordJson: string,
    keepRacialPath: boolean,
  ): string;
  export function get_book_challenge_questions(bookJson: string): string;
  export function verify_book_challenge(
    bookJson: string,
    answersJson: string,
  ): string;
  export function register_book_pack(
    bookJson: string,
    packJson: string,
  ): string;
  export function get_loaded_books(): string;
  export function encode_portrait_webp(
    rgbaBase64: string,
    width: number,
    height: number,
  ): string;
  export function validate_portrait_source_image(
    bytes: Uint8Array,
    mime: string,
  ): string;
  export function serialize_character_for_clipboard(recordJson: string): string;
}
