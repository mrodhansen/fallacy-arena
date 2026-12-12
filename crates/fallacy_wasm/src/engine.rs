use crate::catalog::{catalog, find_opponent, find_persona, Rarity, RoundLead};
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
    pub round_number: u32,
    pub total_rounds: u32,
    pub exchange_in_round: u32,
    pub exchanges_per_round: u32,
    pub round_lead: RoundLead,
    pub round_stance: String,
    pub round_hint_fallacy_id: Option<String>,
    pub round_hint_prompt: Option<String>,
    pub persona_id: Option<String>,
    pub score: u32,
    pub target_score: u32,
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
    pub story_round_idx: u32,
    pub total_rounds: u32,
    pub exchange_idx: u32,
    pub exchanges_per_round: u32,
    pub round_lead: RoundLead,
    pub round_stance: String,
    pub score: u32,
    pub target_score: u32,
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
            story_round_idx: 0,
            total_rounds: 0,
            exchange_idx: 0,
            exchanges_per_round: 1,
            round_lead: RoundLead::Opponent,
            round_stance: String::new(),
            score: 0,
            target_score: 650,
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
        self.story_round_idx = 0;
        self.total_rounds = opp.rounds.len().max(1) as u32;
        self.exchange_idx = 0;
        self.exchanges_per_round = opp.exchanges_per_round.max(1);
        self.score = 0;
        self.target_score = opp.target_score;
        self.active_speaker = ActiveSpeaker::Opponent;
        self.player_pose = SpritePose::Idle;
        self.opponent_pose = SpritePose::Argue;
        self.pose_timer_ms = 2200;
        if let Some(first_round) = opp.rounds.first() {
            self.round_lead = first_round.lead;
            self.round_stance = first_round.stance.clone();
            self.current_opponent_text = first_round.spiel.clone();
            self.round_hint_fallacy_id = Some(first_round.hint_fallacy_id.clone());
            self.round_hint_prompt = Some(first_round.hint_prompt.clone());
        } else {
            self.round_lead = RoundLead::Opponent;
            self.round_stance = "Opening Round".into();
            self.current_opponent_text = opp.intro_line.clone();
            self.round_hint_fallacy_id = None;
            self.round_hint_prompt = None;
        }
        self.opponent_reaction = None;
        self.current_crowd_bark = opp.intro_line.clone();
        self.last_breakdown = None;
        self.history.clear();
        self.match_uses.clear();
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
        self.story_round_idx = 0;
        self.total_rounds = 0;
        self.exchange_idx = 0;
        self.exchanges_per_round = 1;
        self.round_lead = RoundLead::Opponent;
        self.round_stance = "Open Debate".into();
        self.score = 0;
        self.target_score = persona.target_score;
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
        self.pending_sfx.push("gavel_slam".into());
        Ok(())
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
            self.current_crowd_bark = "NO FALLACY DETECTED! SET UP YOUR NEXT TRAP!".into();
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
            let cleaned_reaction = verdict
                .opponent_reaction
                .as_deref()
                .map(str::trim)
                .filter(|r| !r.is_empty())
                .map(str::to_string);
            if cleaned_reaction.is_some() {
                self.opponent_reaction = cleaned_reaction;
            } else if self.mode == GameMode::Story {
                if let Some(opp) = find_opponent(&self.opponent_id) {
                    let reaction = self.pick_story_reaction(opp, &breakdown);
                    self.opponent_reaction = if reaction.is_empty() {
                        None
                    } else {
                        Some(reaction)
                    };
                }
            } else {
                self.opponent_reaction =
                    Some("Impossible—my argument circuits are overloading!".into());
            }
            self.enter_victory();
        } else {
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
            self.phase = MatchPhase::Active;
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

        // Story Mode: structured alternating rounds with live AI back-and-forth exchanges inside each round!
        if self.exchange_idx + 1 < self.exchanges_per_round {
            self.exchange_idx += 1;
            self.phase = MatchPhase::Active;

            let cleaned_reaction = llm_reaction
                .map(|r| r.trim().to_string())
                .filter(|r| !r.is_empty());
            if cleaned_reaction.is_some() {
                self.opponent_reaction = cleaned_reaction;
            } else if let Some(opp) = find_opponent(&self.opponent_id) {
                let fallback_reaction = self.pick_story_reaction(opp, breakdown);
                self.opponent_reaction = if fallback_reaction.is_empty() {
                    None
                } else {
                    Some(fallback_reaction)
                };
            } else {
                self.opponent_reaction = None;
            }

            self.current_opponent_text = llm_reply
                .map(|r| r.trim().to_string())
                .filter(|r| !r.is_empty())
                .unwrap_or_else(|| {
                    "Hold on—defend that claim properly! That doesn't answer my point at all!"
                        .into()
                });
            return;
        }

        // Current round finished! Either conclude the hearing or advance to the next predetermined round.
        if self.story_round_idx + 1 >= self.total_rounds {
            self.opponent_reaction = None;
            self.enter_defeat();
            return;
        }

        self.story_round_idx += 1;
        self.exchange_idx = 0;
        self.phase = MatchPhase::Active;

        if let Some(opp) = find_opponent(&self.opponent_id) {
            let reaction = self.pick_story_reaction(opp, breakdown);
            self.opponent_reaction = if reaction.is_empty() {
                None
            } else {
                Some(reaction)
            };
            if let Some(next_round) = opp.rounds.get(self.story_round_idx as usize) {
                self.round_lead = next_round.lead;
                self.round_stance = next_round.stance.clone();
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

    pub fn replay_victory_poses(&mut self) {
        self.player_pose = SpritePose::React;
        self.opponent_pose = SpritePose::Fainted;
        self.pose_timer_ms = 0;
        self.active_speaker = ActiveSpeaker::Player;
    }

    fn enter_victory(&mut self) {
        self.phase = MatchPhase::Victory;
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
                "CRITICAL DIALECTIC OVERLOAD! Your shameless sophistry has shattered my policy brief! You win!".into();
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
        self.player_pose = SpritePose::Fainted;
        self.opponent_pose = SpritePose::Argue;
        self.pose_timer_ms = 0;
        self.active_speaker = ActiveSpeaker::Opponent;
        self.pending_sfx.push("gavel_slam".into());
        if let Some(opp) = find_opponent(&self.opponent_id) {
            self.current_opponent_text = opp.defeat_line.clone();
        } else {
            self.current_opponent_text =
                "The final round concludes and my thesis stands undefeated!".into();
        }
        self.current_crowd_bark = "FINAL ROUND CONCLUDED!".into();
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
        let round_number = if self.mode == GameMode::Story {
            self.story_round_idx + 1
        } else {
            self.round_index + 1
        };
        let exchange_in_round = if self.mode == GameMode::Story {
            self.exchange_idx + 1
        } else {
            1
        };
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
            round_number,
            total_rounds: self.total_rounds,
            exchange_in_round,
            exchanges_per_round: self.exchanges_per_round,
            round_lead: self.round_lead,
            round_stance: self.round_stance.clone(),
            round_hint_fallacy_id: self.round_hint_fallacy_id.clone(),
            round_hint_prompt: self.round_hint_prompt.clone(),
            persona_id: self.persona_id.clone(),
            score: self.score,
            target_score: self.target_score,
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
    fn story_rounds_alternate_opponent_and_player_claims_with_ai_back_and_forth() {
        let mut engine = GameEngine::new();
        engine.start_story_match("barnaby").unwrap();
        assert!(engine.question.contains("Idaho"));
        assert!(engine.question.to_lowercase().contains("public land"));

        let s0 = engine.snapshot();
        assert_eq!(s0.round_number, 1);
        assert_eq!(s0.total_rounds, 4);
        assert_eq!(s0.exchange_in_round, 1);
        assert_eq!(s0.exchanges_per_round, 2);
        assert_eq!(s0.round_lead, RoundLead::Opponent);

        // Even after ticking for 10 minutes, no timer expires!
        engine.tick(600_000);
        assert_eq!(engine.phase, MatchPhase::Active);

        // Turn 1 (Round 1, Exchange 1 -> AI pushes back for Round 1, Exchange 2)
        engine.begin_judging().unwrap();
        let v1 = JudgeVerdictInput {
            fallacies: vec![DetectedFallacyInput {
                id: "ad_hominem".into(),
                cleverness: 4,
                quote: "muddy overalls".into(),
                explanation: "personal jab".into(),
            }],
            genuine_logic_detected: false,
            judge_quip: "Ouch!".into(),
            opponent_reply: Some("My overalls have nothing to do with housing costs—answer my point!".into()),
            opponent_reaction: Some("Hey, leave my overalls out of this!".into()),
        };
        engine.apply_verdict("Nice muddy overalls!", v1).unwrap();
        let s1 = engine.snapshot();
        assert_eq!(s1.phase, MatchPhase::Active);
        assert_eq!(s1.round_number, 1);
        assert_eq!(s1.exchange_in_round, 2);
        assert_eq!(s1.current_opponent_text, "My overalls have nothing to do with housing costs—answer my point!");

        // Turn 2 (Round 1, Exchange 2 -> advances to Round 2, Exchange 1 where Player stakes a claim!)
        engine.begin_judging().unwrap();
        let v2 = JudgeVerdictInput {
            fallacies: vec![DetectedFallacyInput {
                id: "slippery_slope".into(),
                cleverness: 4,
                quote: "pave the rivers".into(),
                explanation: "absurd escalation".into(),
            }],
            genuine_logic_detected: false,
            judge_quip: "Wild leap!".into(),
            opponent_reply: None,
            opponent_reaction: None,
        };
        engine.apply_verdict("Next you will pave the rivers!", v2).unwrap();
        let s2 = engine.snapshot();
        assert_eq!(s2.phase, MatchPhase::Active);
        assert_eq!(s2.round_number, 2);
        assert_eq!(s2.exchange_in_round, 1);
        assert_eq!(s2.round_lead, RoundLead::Player);

        // Turn 3 (Round 2, Exchange 1: player stakes bold bailey -> Barnaby AI challenges it!)
        engine.begin_judging().unwrap();
        let v3 = JudgeVerdictInput {
            fallacies: vec![],
            genuine_logic_detected: false,
            judge_quip: "Bold setup!".into(),
            opponent_reply: Some("Outlaw camping?! Selling vacant lots by the highway doesn't ban a single trail!".into()),
            opponent_reaction: Some("Now hold on a second!".into()),
        };
        engine.apply_verdict("Selling one acre bans all camping forever!", v3).unwrap();
        let s3 = engine.snapshot();
        assert_eq!(s3.round_number, 2);
        assert_eq!(s3.exchange_in_round, 2);
        assert_eq!(s3.round_lead, RoundLead::Player);

        // Turn 4 (Round 2, Exchange 2: player executes Motte-and-Bailey retreat and wins!)
        engine.begin_judging().unwrap();
        let v4 = JudgeVerdictInput {
            fallacies: vec![DetectedFallacyInput {
                id: "motte_and_bailey".into(),
                cleverness: 8,
                quote: "All I'm saying is families deserve weekend trails".into(),
                explanation: "retreated from extreme bailey to safe motte".into(),
            }],
            genuine_logic_detected: false,
            judge_quip: "Textbook retreat!".into(),
            opponent_reply: None,
            opponent_reaction: None,
        };
        engine.apply_verdict("All I'm saying is families deserve weekend trails!", v4).unwrap();
        assert_eq!(engine.phase, MatchPhase::Victory);
        assert!(engine.opponent_reaction.is_some());
        assert!(engine.progress.defeated_opponents.contains("barnaby"));
    }

    #[test]
    fn finishing_all_story_rounds_below_target_concludes_match_without_timer() {
        let mut engine = GameEngine::new();
        engine.start_story_match("barnaby").unwrap();
        // Barnaby has 4 rounds x 2 exchanges = 8 turns
        for _ in 0..8 {
            assert_eq!(engine.phase, MatchPhase::Active);
            engine.begin_judging().unwrap();
            let v = JudgeVerdictInput {
                fallacies: vec![],
                genuine_logic_detected: true,
                judge_quip: "Too reasonable!".into(),
                opponent_reply: Some("Try harder!".into()),
                opponent_reaction: None,
            };
            engine.apply_verdict("Let us compromise sensibly.", v).unwrap();
        }
        assert_eq!(engine.phase, MatchPhase::Defeat);
    }

    #[test]
    fn catalog_has_85_fallacies_and_escalating_story_rounds_with_academic_grand_arbiter() {
        let cat = catalog();
        assert_eq!(cat.fallacies.len(), 85);
        assert_eq!(cat.opponents.len(), 6);
        assert_eq!(cat.freeplay.personas.len(), 4);
        assert_eq!(
            cat.freeplay.topic_packs.iter().map(|p| p.topics.len()).sum::<usize>(),
            60
        );

        let totals: Vec<u32> = cat
            .opponents
            .iter()
            .map(|o| (o.rounds.len() as u32) * o.exchanges_per_round)
            .collect();
        assert_eq!(totals, vec![8, 8, 12, 18, 18, 24]);

        let arbiter = find_opponent("aristotle_ix").unwrap();
        assert!(arbiter.question.to_lowercase().contains("free will"));
        assert_eq!(arbiter.rounds.len(), 6);
        assert_eq!(arbiter.exchanges_per_round, 4);
    }
}
