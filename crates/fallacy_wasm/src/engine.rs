use crate::catalog::{catalog, find_opponent, find_persona, Rarity};
use crate::scoring::{score_turn, JudgeVerdictInput, TurnScoreBreakdown};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GameMode {
    Story,
    FreePlay,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MatchPhase {
    Menu,
    Active,
    Judging,
    Victory,
    Defeat,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ActiveSpeaker {
    Opponent,
    Player,
    Judge,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SpritePose {
    Idle = 0,
    Argue = 1,
    React = 2,   // Player: Smug, Opponent: Shocked
    Fainted = 3, // Player: Shocked, Opponent: Defeated
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TranscriptTurn {
    pub turn_index: u32,
    pub opponent_spiel: String,
    pub player_argument: String,
    pub breakdown: TurnScoreBreakdown,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ProgressSnapshot {
    pub unlocked_fallacies: BTreeSet<String>,
    pub defeated_opponents: BTreeSet<String>,
    pub best_scores: BTreeMap<String, u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MatchStateSnapshot {
    pub mode: GameMode,
    pub phase: MatchPhase,
    pub opponent_id: String,
    pub opponent_name: String,
    pub opponent_title: String,
    pub opponent_sprite_id: String,
    pub venue: String,
    pub topic: String,
    pub question: String,
    pub opponent_position: String,
    pub player_position: String,
    pub round_index: u32,
    pub round_hint_fallacy_id: Option<String>,
    pub round_hint_prompt: Option<String>,
    pub persona_id: Option<String>,
    pub score: u32,
    pub target_score: u32,
    pub remaining_ms: u64,
    pub total_ms: u64,
    pub timer_paused: bool,
    pub ui_paused: bool,
    pub active_speaker: ActiveSpeaker,
    pub opponent_pose: SpritePose,
    pub current_opponent_text: String,
    pub opponent_reaction: Option<String>,
    pub current_crowd_bark: String,
    pub last_breakdown: Option<TurnScoreBreakdown>,
    pub history: Vec<TranscriptTurn>,
    pub progress: ProgressSnapshot,
    pub pending_sfx: Vec<String>,
}

pub struct GameEngine {
    pub mode: GameMode,
    pub phase: MatchPhase,
    pub opponent_id: String,
    pub opponent_name: String,
    pub opponent_title: String,
    pub opponent_sprite_id: String,
    pub venue: String,
    pub topic: String,
    pub question: String,
    pub opponent_position: String,
    pub player_position: String,
    pub round_hint_fallacy_id: Option<String>,
    pub round_hint_prompt: Option<String>,
    pub persona_id: Option<String>,
    pub round_index: u32,
    pub score: u32,
    pub target_score: u32,
    pub remaining_ms: u64,
    pub total_ms: u64,
    pub ui_paused: bool,
    pub active_speaker: ActiveSpeaker,
    pub player_pose: SpritePose,
    pub opponent_pose: SpritePose,
    pub pose_timer_ms: u64,
    pub current_opponent_text: String,
    pub opponent_reaction: Option<String>,
    pub current_crowd_bark: String,
    pub last_breakdown: Option<TurnScoreBreakdown>,
    pub history: Vec<TranscriptTurn>,
    pub match_uses: BTreeMap<String, u32>,
    pub progress: ProgressSnapshot,
    pub pending_sfx: Vec<String>,
    low_time_warned: bool,
    bark_counter: usize,
}

impl Default for GameEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl GameEngine {
    pub fn new() -> Self {
        Self {
            mode: GameMode::Story,
            phase: MatchPhase::Menu,
            opponent_id: String::new(),
            opponent_name: String::new(),
            opponent_title: String::new(),
            opponent_sprite_id: "barnaby".into(),
            venue: "Grand Tribunal Hall".into(),
            topic: String::new(),
            question: String::new(),
            opponent_position: String::new(),
            player_position: String::new(),
            round_hint_fallacy_id: None,
            round_hint_prompt: None,
            persona_id: None,
            round_index: 0,
            score: 0,
            target_score: 750,
            remaining_ms: 120_000,
            total_ms: 120_000,
            ui_paused: false,
            active_speaker: ActiveSpeaker::Opponent,
            player_pose: SpritePose::Idle,
            opponent_pose: SpritePose::Idle,
            pose_timer_ms: 0,
            current_opponent_text: String::new(),
            opponent_reaction: None,
            current_crowd_bark: String::new(),
            last_breakdown: None,
            history: Vec::new(),
            match_uses: BTreeMap::new(),
            progress: ProgressSnapshot::default(),
            pending_sfx: Vec::new(),
            low_time_warned: false,
            bark_counter: 0,
        }
    }

    pub fn start_story_match(&mut self, opponent_id: &str) -> Result<(), String> {
        let opp = find_opponent(opponent_id)
            .ok_or_else(|| format!("Unknown story opponent: {opponent_id}"))?;
        self.mode = GameMode::Story;
        self.phase = MatchPhase::Active;
        self.opponent_id = opp.id.clone();
        self.opponent_name = opp.name.clone();
        self.opponent_title = opp.title.clone();
        self.opponent_sprite_id = opp.id.clone();
        self.venue = opp.venue.clone();
        self.topic = opp.topic.clone();
        self.question = opp.question.clone();
        self.opponent_position = opp.opponent_position.clone();
        self.player_position = opp.player_position.clone();
        self.persona_id = None;
        self.round_index = 0;
        self.score = 0;
        self.target_score = opp.target_score;
        self.total_ms = (opp.time_limit_secs as u64) * 1000;
        self.remaining_ms = self.total_ms;
        self.ui_paused = false;
        self.active_speaker = ActiveSpeaker::Opponent;
        self.player_pose = SpritePose::Idle;
        self.opponent_pose = SpritePose::Argue;
        self.pose_timer_ms = 2200;
        if let Some(first_round) = opp.rounds.first() {
            self.current_opponent_text = first_round.spiel.clone();
            self.round_hint_fallacy_id = Some(first_round.hint_fallacy_id.clone());
            self.round_hint_prompt = Some(first_round.hint_prompt.clone());
        } else {
            self.current_opponent_text = opp.intro_line.clone();
            self.round_hint_fallacy_id = None;
            self.round_hint_prompt = None;
        }
        self.opponent_reaction = None;
        self.current_crowd_bark = opp.intro_line.clone();
        self.last_breakdown = None;
        self.history.clear();
        self.match_uses.clear();
        self.low_time_warned = false;
        self.pending_sfx.push("gavel_slam".into());
        Ok(())
    }

    pub fn start_freeplay_match(
        &mut self,
        persona_id: &str,
        question: &str,
        opponent_position: &str,
        player_position: &str,
        opening_spiel: &str,
    ) -> Result<(), String> {
        let persona = find_persona(persona_id)
            .ok_or_else(|| format!("Unknown freeplay persona: {persona_id}"))?;
        let trimmed_q = question.trim();
        let trimmed_spiel = opening_spiel.trim();
        if trimmed_q.is_empty() || trimmed_spiel.is_empty() {
            return Err("Question and opening spiel must be non-empty".into());
        }
        self.mode = GameMode::FreePlay;
        self.phase = MatchPhase::Active;
        self.opponent_id = format!("freeplay_{}", persona.id);
        self.opponent_name = persona.name.clone();
        self.opponent_title = persona.title.clone();
        self.opponent_sprite_id = "oracle".into();
        self.venue = "Dialectic Automaton Chamber".into();
        self.topic = trimmed_q.to_string();
        self.question = trimmed_q.to_string();
        self.opponent_position = if opponent_position.trim().is_empty() {
            "Argues the opposing thesis.".into()
        } else {
            opponent_position.trim().to_string()
        };
        self.player_position = if player_position.trim().is_empty() {
            "Take the opposite side with shameless fallacies.".into()
        } else {
            player_position.trim().to_string()
        };
        self.round_hint_fallacy_id = None;
        self.round_hint_prompt = None;
        self.persona_id = Some(persona.id.clone());
        self.round_index = 0;
        self.score = 0;
        self.target_score = persona.target_score;
        self.total_ms = (persona.time_limit_secs as u64) * 1000;
        self.remaining_ms = self.total_ms;
        self.ui_paused = false;
        self.active_speaker = ActiveSpeaker::Opponent;
        self.player_pose = SpritePose::Idle;
        self.opponent_pose = SpritePose::Argue;
        self.pose_timer_ms = 2200;
        self.current_opponent_text = trimmed_spiel.to_string();
        self.opponent_reaction = None;
        self.current_crowd_bark = "FREE PLAY! BAIT THE AI WITH FALLACIES!".into();
        self.last_breakdown = None;
        self.history.clear();
        self.match_uses.clear();
        self.low_time_warned = false;
        self.pending_sfx.push("gavel_slam".into());
        Ok(())
    }

    pub fn set_ui_paused(&mut self, paused: bool) {
        self.ui_paused = paused;
    }

    pub fn begin_judging(&mut self) -> Result<(), String> {
        if self.phase != MatchPhase::Active {
            return Err("Cannot submit argument outside Active phase".into());
        }
        self.phase = MatchPhase::Judging;
        self.active_speaker = ActiveSpeaker::Player;
        self.player_pose = SpritePose::Argue;
        self.pose_timer_ms = 1800;
        Ok(())
    }

    pub fn cancel_judging(&mut self) {
        if self.phase == MatchPhase::Judging {
            self.phase = MatchPhase::Active;
            self.active_speaker = ActiveSpeaker::Player;
            self.player_pose = SpritePose::Idle;
        }
    }

    pub fn return_to_menu(&mut self) {
        self.phase = MatchPhase::Menu;
        self.ui_paused = false;
        self.opponent_reaction = None;
        self.player_pose = SpritePose::Idle;
        self.opponent_pose = SpritePose::Idle;
    }

    pub fn tick(&mut self, dt_ms: u64) {
        if self.pose_timer_ms > 0 {
            self.pose_timer_ms = self.pose_timer_ms.saturating_sub(dt_ms);
            if self.pose_timer_ms == 0 && self.phase == MatchPhase::Active {
                self.player_pose = SpritePose::Idle;
                self.opponent_pose = SpritePose::Idle;
            }
        }

        // Timer ONLY ticks during Active phase when not paused by UI overlays (case intro, verdict stamps, grimoire, pause menu).
        if self.phase != MatchPhase::Active || self.ui_paused {
            return;
        }

        self.remaining_ms = self.remaining_ms.saturating_sub(dt_ms);
        if self.remaining_ms <= 20_000 && !self.low_time_warned && self.remaining_ms > 0 {
            self.low_time_warned = true;
            let barks = &catalog().barks.low_time_panic;
            if !barks.is_empty() {
                self.current_crowd_bark = barks[self.bark_counter % barks.len()].clone();
                self.bark_counter += 1;
            }
        }

        if self.remaining_ms == 0 {
            self.enter_defeat();
        }
    }

    pub fn apply_verdict(
        &mut self,
        player_argument: &str,
        verdict: JudgeVerdictInput,
    ) -> Result<TurnScoreBreakdown, String> {
        if self.phase != MatchPhase::Judging {
            return Err("Engine is not in Judging phase".into());
        }

        let breakdown = score_turn(
            &verdict,
            &mut self.match_uses,
            &mut self.progress.unlocked_fallacies,
        );

        let prior_spiel = self.current_opponent_text.clone();
        self.history.push(TranscriptTurn {
            turn_index: self.round_index + 1,
            opponent_spiel: prior_spiel,
            player_argument: player_argument.to_string(),
            breakdown: breakdown.clone(),
        });

        self.score = self.score.saturating_add(breakdown.total_points);
        self.round_index += 1;
        self.last_breakdown = Some(breakdown.clone());

        if breakdown.genuine_logic_penalty {
            self.remaining_ms = self.remaining_ms.saturating_sub(breakdown.time_penalty_ms);
            self.player_pose = SpritePose::Fainted;
            self.opponent_pose = SpritePose::Argue;
            self.pose_timer_ms = 2400;
            self.active_speaker = ActiveSpeaker::Judge;
            self.pending_sfx.push("logic_boo".into());
            let boos = &catalog().barks.logic_boos;
            if !boos.is_empty() {
                self.current_crowd_bark = boos[self.bark_counter % boos.len()].clone();
                self.bark_counter += 1;
            }
        } else if breakdown.total_points == 0 {
            self.player_pose = SpritePose::Fainted;
            self.opponent_pose = SpritePose::Idle;
            self.pose_timer_ms = 1800;
            self.active_speaker = ActiveSpeaker::Judge;
            self.pending_sfx.push("logic_boo".into());
            self.current_crowd_bark = "NO FALLACY DETECTED! TRY HARDER!".into();
        } else {
            self.player_pose = if breakdown.stealth_bonus_triggered {
                SpritePose::React
            } else {
                SpritePose::Argue
            };
            self.opponent_pose = SpritePose::React;
            self.pose_timer_ms = 2600;
            self.active_speaker = ActiveSpeaker::Player;

            if matches!(breakdown.highest_rarity, Some(Rarity::Mythic | Rarity::Arcane)) {
                self.pending_sfx.push("mythic_strike".into());
            } else if breakdown.combo_count >= 2 {
                self.pending_sfx.push("combo_fanfare".into());
            } else {
                self.pending_sfx.push("fallacy_hit".into());
            }

            if breakdown.combo_count >= 2 {
                let cheers = &catalog().barks.combo_cheers;
                if !cheers.is_empty() {
                    self.current_crowd_bark = cheers[self.bark_counter % cheers.len()].clone();
                    self.bark_counter += 1;
                }
            } else if breakdown.stealth_bonus_triggered {
                let gasps = &catalog().barks.stealth_gasps;
                if !gasps.is_empty() {
                    self.current_crowd_bark = gasps[self.bark_counter % gasps.len()].clone();
                    self.bark_counter += 1;
                }
            } else if let Some(first) = breakdown.items.first() {
                self.current_crowd_bark = first.judge_quip.clone();
            }
        }

        if self.score >= self.target_score {
            self.opponent_reaction = None;
            self.enter_victory();
        } else if self.remaining_ms == 0 {
            self.opponent_reaction = None;
            self.enter_defeat();
        } else {
            self.phase = MatchPhase::Active;
            self.advance_opponent_turn(&breakdown, verdict.opponent_reply, verdict.opponent_reaction);
        }

        Ok(breakdown)
    }

    fn advance_opponent_turn(
        &mut self,
        breakdown: &TurnScoreBreakdown,
        llm_reply: Option<String>,
        llm_reaction: Option<String>,
    ) {
        if self.mode == GameMode::FreePlay {
            self.opponent_reaction = llm_reaction
                .map(|r| r.trim().to_string())
                .filter(|r| !r.is_empty());
            self.current_opponent_text = llm_reply
                .map(|r| r.trim().to_string())
                .filter(|r| !r.is_empty())
                .unwrap_or_else(|| {
                    "Wait a second—that doesn't follow at all! Answer my actual point!".into()
                });
            return;
        }

        if let Some(opp) = find_opponent(&self.opponent_id) {
            let reaction = self.pick_story_reaction(opp, breakdown);
            self.opponent_reaction = if reaction.is_empty() {
                None
            } else {
                Some(reaction)
            };
            if let Some(next_round) = opp
                .rounds
                .get((self.round_index as usize) % opp.rounds.len().max(1))
            {
                self.current_opponent_text = next_round.spiel.clone();
                self.round_hint_fallacy_id = Some(next_round.hint_fallacy_id.clone());
                self.round_hint_prompt = Some(next_round.hint_prompt.clone());
                return;
            }
        }
        self.current_opponent_text =
            "Wait a second—that doesn't even follow! Answer my actual point!".into();
    }

    fn pick_story_reaction(
        &mut self,
        opp: &crate::catalog::StoryOpponent,
        breakdown: &TurnScoreBreakdown,
    ) -> String {
        if breakdown.genuine_logic_penalty && !opp.reactions.on_genuine_logic.is_empty() {
            let idx = self.bark_counter % opp.reactions.on_genuine_logic.len();
            self.bark_counter += 1;
            return opp.reactions.on_genuine_logic[idx].clone();
        }
        if breakdown.combo_count >= 2 && !opp.reactions.on_combo.is_empty() {
            let idx = self.bark_counter % opp.reactions.on_combo.len();
            self.bark_counter += 1;
            return opp.reactions.on_combo[idx].clone();
        }
        if breakdown.stealth_bonus_triggered && !opp.reactions.on_stealth_hit.is_empty() {
            let idx = self.bark_counter % opp.reactions.on_stealth_hit.len();
            self.bark_counter += 1;
            return opp.reactions.on_stealth_hit[idx].clone();
        }
        for item in &breakdown.items {
            if let Some(matched) = opp
                .reactions
                .by_fallacy
                .iter()
                .find(|r| r.fallacy_id == item.id)
            {
                return matched.rebuttal.clone();
            }
        }
        String::new()
    }

    fn enter_victory(&mut self) {
        self.phase = MatchPhase::Victory;
        self.ui_paused = false;
        self.player_pose = SpritePose::React;
        self.opponent_pose = SpritePose::Fainted;
        self.pose_timer_ms = 0;
        self.active_speaker = ActiveSpeaker::Player;
        self.pending_sfx.push("victory_chime".into());

        if self.mode == GameMode::Story {
            self.progress.defeated_opponents.insert(self.opponent_id.clone());
            if let Some(opp) = find_opponent(&self.opponent_id) {
                self.current_opponent_text = opp.victory_line.clone();
            }
        } else {
            self.current_opponent_text =
                "CRITICAL DIALECTIC OVERLOAD! Your shameless sophistry has shattered my logic circuits! You win!".into();
        }

        let best = self
            .progress
            .best_scores
            .entry(self.opponent_id.clone())
            .or_insert(0);
        if self.score > *best {
            *best = self.score;
        }

        let wins = &catalog().barks.clutch_victory;
        if !wins.is_empty() {
            self.current_crowd_bark = wins[self.bark_counter % wins.len()].clone();
            self.bark_counter += 1;
        }
    }

    fn enter_defeat(&mut self) {
        self.phase = MatchPhase::Defeat;
        self.ui_paused = false;
        self.player_pose = SpritePose::Fainted;
        self.opponent_pose = SpritePose::Argue;
        self.pose_timer_ms = 0;
        self.active_speaker = ActiveSpeaker::Opponent;
        self.pending_sfx.push("gavel_slam".into());
        if self.mode == GameMode::Story {
            if let Some(opp) = find_opponent(&self.opponent_id) {
                self.current_opponent_text = opp.defeat_line.clone();
            }
        } else {
            self.current_opponent_text =
                "Time expired! My impeccably reasoned thesis stands undefeated. Better luck next fallacy!".into();
        }
        self.current_crowd_bark = "TIME'S UP! LOGIC PREVAILS (UNFORTUNATELY)!".into();
    }

    pub fn import_progress(&mut self, snap: ProgressSnapshot) {
        for f in snap.unlocked_fallacies {
            if crate::catalog::find_fallacy(&f).is_some() {
                self.progress.unlocked_fallacies.insert(f);
            }
        }
        for o in snap.defeated_opponents {
            self.progress.defeated_opponents.insert(o);
        }
        for (k, v) in snap.best_scores {
            let entry = self.progress.best_scores.entry(k).or_insert(0);
            if v > *entry {
                *entry = v;
            }
        }
    }

    pub fn snapshot(&mut self) -> MatchStateSnapshot {
        let sfx = std::mem::take(&mut self.pending_sfx);
        MatchStateSnapshot {
            mode: self.mode,
            phase: self.phase,
            opponent_id: self.opponent_id.clone(),
            opponent_name: self.opponent_name.clone(),
            opponent_title: self.opponent_title.clone(),
            opponent_sprite_id: self.opponent_sprite_id.clone(),
            venue: self.venue.clone(),
            topic: self.topic.clone(),
            question: self.question.clone(),
            opponent_position: self.opponent_position.clone(),
            player_position: self.player_position.clone(),
            round_index: self.round_index,
            round_hint_fallacy_id: self.round_hint_fallacy_id.clone(),
            round_hint_prompt: self.round_hint_prompt.clone(),
            persona_id: self.persona_id.clone(),
            score: self.score,
            target_score: self.target_score,
            remaining_ms: self.remaining_ms,
            total_ms: self.total_ms,
            timer_paused: self.phase != MatchPhase::Active || self.ui_paused,
            ui_paused: self.ui_paused,
            active_speaker: self.active_speaker,
            opponent_pose: self.opponent_pose,
            current_opponent_text: self.current_opponent_text.clone(),
            opponent_reaction: self.opponent_reaction.clone(),
            current_crowd_bark: self.current_crowd_bark.clone(),
            last_breakdown: self.last_breakdown.clone(),
            history: self.history.clone(),
            progress: self.progress.clone(),
            pending_sfx: sfx,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::scoring::DetectedFallacyInput;

    #[test]
    fn timer_pauses_during_judging_and_ui_pause_and_separates_reaction() {
        let mut engine = GameEngine::new();
        engine.start_story_match("brenda").unwrap();
        assert_eq!(engine.question, "Should lawns be allowed above 2.4 inches?");
        let initial_ms = engine.remaining_ms;

        engine.set_ui_paused(true);
        engine.tick(10_000);
        assert_eq!(engine.remaining_ms, initial_ms);

        engine.set_ui_paused(false);
        engine.tick(1000);
        assert_eq!(engine.remaining_ms, initial_ms - 1000);

        engine.begin_judging().unwrap();
        engine.tick(30_000);
        assert_eq!(engine.remaining_ms, initial_ms - 1000);

        let verdict = JudgeVerdictInput {
            fallacies: vec![DetectedFallacyInput {
                id: "ad_hominem".into(),
                cleverness: 5,
                quote: "obsessed with calipers".into(),
                explanation: "personal attack".into(),
            }],
            genuine_logic_detected: false,
            judge_quip: "Petty!".into(),
            opponent_reply: None,
            opponent_reaction: None,
        };
        engine.apply_verdict("You are obsessed with calipers!", verdict).unwrap();
        // Reaction MUST be separate from round 2 spiel!
        assert!(engine.opponent_reaction.is_some());
        assert!(engine.current_opponent_text.contains("raccoons"));
        assert!(!engine
            .current_opponent_text
            .contains(engine.opponent_reaction.as_deref().unwrap_or("NONE")));
    }

    #[test]
    fn catalog_has_all_75_fallacies_and_6_opponents() {
        let cat = catalog();
        assert_eq!(cat.fallacies.len(), 75);
        assert_eq!(cat.opponents.len(), 6);
        assert_eq!(cat.freeplay.personas.len(), 4);
        assert_eq!(
            cat.freeplay.topic_packs.iter().map(|p| p.topics.len()).sum::<usize>(),
            60
        );
    }
}
