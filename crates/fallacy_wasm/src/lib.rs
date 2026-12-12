pub mod catalog;
pub mod engine;
pub mod renderer;
pub mod scoring;

use engine::{GameEngine, ProgressSnapshot};
use renderer::{StageRenderer, STAGE_H, STAGE_W};
use scoring::JudgeVerdictInput;
use wasm_bindgen::prelude::*;
use wasm_bindgen::Clamped;
use web_sys::{CanvasRenderingContext2d, ImageData};

#[wasm_bindgen]
pub struct FallacyArenaWasm {
    engine: GameEngine,
    renderer: StageRenderer,
}

impl Default for FallacyArenaWasm {
    fn default() -> Self {
        Self::new()
    }
}

#[wasm_bindgen]
impl FallacyArenaWasm {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self {
            engine: GameEngine::new(),
            renderer: StageRenderer::new(),
        }
    }

    #[wasm_bindgen]
    pub fn stage_width(&self) -> u32 {
        STAGE_W as u32
    }

    #[wasm_bindgen]
    pub fn stage_height(&self) -> u32 {
        STAGE_H as u32
    }

    #[wasm_bindgen]
    pub fn get_fallacies_json(&self) -> String {
        catalog::raw_fallacies_json().to_string()
    }

    #[wasm_bindgen]
    pub fn get_story_opponents_json(&self) -> String {
        catalog::raw_story_opponents_json().to_string()
    }

    #[wasm_bindgen]
    pub fn get_freeplay_data_json(&self) -> String {
        catalog::raw_freeplay_json().to_string()
    }

    #[wasm_bindgen]
    pub fn load_stage_assets(&mut self, albedo_rgba: &[u8], normal_rgba: &[u8]) -> Result<(), JsValue> {
        self.renderer
            .load_stage(albedo_rgba, normal_rgba)
            .map_err(|e| JsValue::from_str(&e))
    }

    #[wasm_bindgen]
    pub fn load_character_strip(
        &mut self,
        is_player: bool,
        width: u32,
        height: u32,
        rgba: &[u8],
    ) -> Result<(), JsValue> {
        self.renderer
            .load_character_strip(is_player, width as usize, height as usize, rgba)
            .map_err(|e| JsValue::from_str(&e))
    }

    #[wasm_bindgen]
    pub fn import_progress_json(&mut self, json: &str) -> Result<(), JsValue> {
        let snap: ProgressSnapshot = serde_json::from_str(json)
            .map_err(|e| JsValue::from_str(&format!("Invalid progress JSON: {e}")))?;
        self.engine.import_progress(snap);
        Ok(())
    }

    #[wasm_bindgen]
    pub fn export_progress_json(&self) -> String {
        serde_json::to_string(&self.engine.progress).unwrap_or_else(|_| "{}".into())
    }

    #[wasm_bindgen]
    pub fn start_story_match(&mut self, opponent_id: &str) -> Result<String, JsValue> {
        self.engine
            .start_story_match(opponent_id)
            .map_err(|e| JsValue::from_str(&e))?;
        self.renderer.trigger_gavel_slam(false);
        Ok(self.get_state_json())
    }

    #[wasm_bindgen]
    pub fn start_freeplay_match(
        &mut self,
        persona_id: &str,
        question: &str,
        opponent_position: &str,
        player_position: &str,
        opening_spiel: &str,
    ) -> Result<String, JsValue> {
        self.engine
            .start_freeplay_match(
                persona_id,
                question,
                opponent_position,
                player_position,
                opening_spiel,
            )
            .map_err(|e| JsValue::from_str(&e))?;
        self.renderer.trigger_gavel_slam(false);
        Ok(self.get_state_json())
    }

    #[wasm_bindgen]
    pub fn return_to_menu(&mut self) -> String {
        self.engine.return_to_menu();
        self.get_state_json()
    }

    #[wasm_bindgen]
    pub fn begin_judging(&mut self) -> Result<String, JsValue> {
        self.engine
            .begin_judging()
            .map_err(|e| JsValue::from_str(&e))?;
        Ok(self.get_state_json())
    }

    #[wasm_bindgen]
    pub fn cancel_judging(&mut self) -> String {
        self.engine.cancel_judging();
        self.get_state_json()
    }

    #[wasm_bindgen]
    pub fn apply_verdict_json(
        &mut self,
        player_argument: &str,
        verdict_json: &str,
    ) -> Result<String, JsValue> {
        let verdict: JudgeVerdictInput = serde_json::from_str(verdict_json)
            .map_err(|e| JsValue::from_str(&format!("Invalid judge verdict JSON: {e}")))?;
        let breakdown = self
            .engine
            .apply_verdict(player_argument, verdict)
            .map_err(|e| JsValue::from_str(&e))?;

        if breakdown.genuine_logic_penalty || breakdown.total_points == 0 {
            self.renderer.trigger_gavel_slam(true);
        } else if let Some(rarity) = breakdown.highest_rarity {
            self.renderer.spawn_fallacy_burst(rarity, breakdown.combo_count);
            if breakdown.combo_count >= 2 {
                self.renderer.trigger_gavel_slam(false);
            }
        }
        Ok(self.get_state_json())
    }

    #[wasm_bindgen]
    pub fn trigger_gavel_slam(&mut self) {
        self.renderer.trigger_gavel_slam(false);
    }

    #[wasm_bindgen]
    pub fn trigger_defeat_animation(&mut self) {
        self.engine.replay_victory_poses();
        self.renderer.trigger_knockout_finale();
    }

    #[wasm_bindgen]
    pub fn tick_and_render(
        &mut self,
        dt_ms: u32,
        ctx: &CanvasRenderingContext2d,
    ) -> Result<(), JsValue> {
        self.engine.tick(dt_ms as u64);
        let rgba = self.renderer.update_and_render(
            dt_ms as u64,
            self.engine.phase,
            self.engine.active_speaker,
            self.engine.player_pose,
            self.engine.opponent_pose,
        );
        let img = ImageData::new_with_u8_clamped_array_and_sh(
            Clamped(rgba),
            STAGE_W as u32,
            STAGE_H as u32,
        )?;
        ctx.put_image_data(&img, 0.0, 0.0)
    }

    #[wasm_bindgen]
    pub fn get_state_json(&mut self) -> String {
        serde_json::to_string(&self.engine.snapshot()).unwrap_or_else(|_| "{}".into())
    }
}
