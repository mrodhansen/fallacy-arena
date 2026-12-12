/* tslint:disable */
/* eslint-disable */

export class FallacyArenaWasm {
    free(): void;
    [Symbol.dispose](): void;
    apply_verdict_json(player_argument: string, verdict_json: string): string;
    begin_judging(): string;
    cancel_judging(): string;
    export_progress_json(): string;
    get_fallacies_json(): string;
    get_freeplay_data_json(): string;
    get_state_json(): string;
    get_story_opponents_json(): string;
    import_progress_json(json: string): void;
    load_character_strip(is_player: boolean, width: number, height: number, rgba: Uint8Array | number[]): void;
    load_stage_assets(albedo_rgba: Uint8Array | number[], normal_rgba: Uint8Array | number[]): void;
    constructor();
    return_to_menu(): string;
    set_ui_paused(paused: boolean): string;
    stage_height(): number;
    stage_width(): number;
    start_freeplay_match(persona_id: string, question: string, opponent_position: string, player_position: string, opening_spiel: string): string;
    start_story_match(opponent_id: string): string;
    tick_and_render(dt_ms: number, ctx: CanvasRenderingContext2D): void;
    trigger_gavel_slam(): void;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_fallacyarenawasm_free: (a: number, b: number) => void;
    readonly fallacyarenawasm_apply_verdict_json: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly fallacyarenawasm_begin_judging: (a: number) => [number, number, number, number];
    readonly fallacyarenawasm_cancel_judging: (a: number) => [number, number];
    readonly fallacyarenawasm_export_progress_json: (a: number) => [number, number];
    readonly fallacyarenawasm_get_fallacies_json: (a: number) => [number, number];
    readonly fallacyarenawasm_get_freeplay_data_json: (a: number) => [number, number];
    readonly fallacyarenawasm_get_state_json: (a: number) => [number, number];
    readonly fallacyarenawasm_get_story_opponents_json: (a: number) => [number, number];
    readonly fallacyarenawasm_import_progress_json: (a: number, b: number, c: number) => [number, number];
    readonly fallacyarenawasm_load_character_strip: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly fallacyarenawasm_load_stage_assets: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly fallacyarenawasm_new: () => number;
    readonly fallacyarenawasm_return_to_menu: (a: number) => [number, number];
    readonly fallacyarenawasm_set_ui_paused: (a: number, b: number) => [number, number];
    readonly fallacyarenawasm_stage_height: (a: number) => number;
    readonly fallacyarenawasm_stage_width: (a: number) => number;
    readonly fallacyarenawasm_start_freeplay_match: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number, number, number];
    readonly fallacyarenawasm_start_story_match: (a: number, b: number, c: number) => [number, number, number, number];
    readonly fallacyarenawasm_tick_and_render: (a: number, b: number, c: any) => [number, number];
    readonly fallacyarenawasm_trigger_gavel_slam: (a: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
