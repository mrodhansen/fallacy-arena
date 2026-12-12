use crate::catalog::{find_fallacy, Rarity};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

pub const STEALTH_CLEVERNESS_THRESHOLD: u8 = 7;
pub const STEALTH_BONUS_MULTIPLIER: f64 = 1.15;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DetectedFallacyInput {
    pub id: String,
    pub cleverness: u8,
    pub quote: String,
    pub explanation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JudgeVerdictInput {
    pub fallacies: Vec<DetectedFallacyInput>,
    pub genuine_logic_detected: bool,
    pub judge_quip: String,
    pub opponent_reply: Option<String>,
    #[serde(default)]
    pub opponent_reaction: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScoredFallacy {
    pub id: String,
    pub name: String,
    pub rarity: Rarity,
    pub base_points: u32,
    pub use_count_in_match: u32,
    pub decay_multiplier: f64,
    pub cleverness: u8,
    pub cleverness_multiplier: f64,
    pub stealth_multiplier: f64,
    pub subtotal_points: u32,
    pub quote: String,
    pub explanation: String,
    pub judge_quip: String,
    pub is_new_unlock: bool,
    pub is_stealth: bool,
    pub counted_for_combo: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TurnScoreBreakdown {
    pub total_points: u32,
    pub combo_count: u32,
    pub combo_multiplier: f64,
    pub avg_cleverness: f64,
    pub stealth_bonus_triggered: bool,
    pub genuine_logic_penalty: bool,
    pub highest_rarity: Option<Rarity>,
    pub items: Vec<ScoredFallacy>,
    pub judge_quip: String,
}

pub fn repeat_decay_multiplier(prior_uses: u32) -> f64 {
    match prior_uses {
        0 => 1.00,
        1 => 0.60,
        2 => 0.30,
        _ => 0.15,
    }
}

pub fn combo_multiplier(distinct_count: u32) -> f64 {
    if distinct_count <= 1 {
        1.0
    } else {
        (1.0 + 0.35 * ((distinct_count - 1) as f64)).min(2.40)
    }
}

pub fn cleverness_multiplier(cleverness: u8) -> f64 {
    let clamped = cleverness.clamp(1, 10) as f64;
    0.75 + (clamped - 1.0) * (1.75 / 9.0)
}

/// Deterministically score a validated judge verdict against the embedded 75-fallacy catalog.
/// - Unknown fallacy IDs are ignored (fail-closed against hallucinated IDs).
/// - Duplicate IDs in the same response count only once (keeping the higher cleverness).
/// - Every distinct fallacy strung together in one turn scores and contributes to the combo chain.
/// - Cross-turn repeats decay via `repeat_decay_multiplier` (1.0 -> 0.6 -> 0.3 -> 0.15).
/// - Stealth hits (cleverness >= 7) earn an explicit 1.15x stealth bonus.
/// - `total_points` is the exact sum of rounded item `subtotal_points` so displayed math always matches.
pub fn score_turn(
    verdict: &JudgeVerdictInput,
    match_uses: &mut BTreeMap<String, u32>,
    codex_unlocked: &mut BTreeSet<String>,
) -> TurnScoreBreakdown {
    let mut best_by_id: BTreeMap<String, DetectedFallacyInput> = BTreeMap::new();
    let mut order: Vec<String> = Vec::new();
    for item in &verdict.fallacies {
        if find_fallacy(&item.id).is_none() {
            continue;
        }
        let clamped_c = item.cleverness.clamp(1, 10);
        if let Some(existing) = best_by_id.get_mut(&item.id) {
            if clamped_c > existing.cleverness {
                existing.cleverness = clamped_c;
                existing.quote = item.quote.clone();
                existing.explanation = item.explanation.clone();
            }
        } else {
            let mut normalized = item.clone();
            normalized.cleverness = clamped_c;
            order.push(item.id.clone());
            best_by_id.insert(item.id.clone(), normalized);
        }
    }

    if order.is_empty() {
        let is_logic_fail = verdict.genuine_logic_detected;
        return TurnScoreBreakdown {
            total_points: 0,
            combo_count: 0,
            combo_multiplier: 1.0,
            avg_cleverness: 0.0,
            stealth_bonus_triggered: false,
            genuine_logic_penalty: is_logic_fail,
            highest_rarity: None,
            items: Vec::new(),
            judge_quip: verdict.judge_quip.clone(),
        };
    }

    let combo_count = order.len() as u32;
    let c_mult = combo_multiplier(combo_count);
    let rounded_c_mult = (c_mult * 100.0).round() / 100.0;
    let counted_for_combo = combo_count >= 2;
    let total_items = order.len() as u32;
    let mut items = Vec::with_capacity(order.len());
    let mut total_points: u32 = 0;
    let mut clever_sum = 0.0_f64;
    let mut highest_rarity: Option<Rarity> = None;
    let mut any_stealth = false;

    for id in order {
        let detected = best_by_id.remove(&id).expect("id present");
        let entry = find_fallacy(&detected.id).expect("validated catalog id");
        let prior_uses = *match_uses.get(&detected.id).unwrap_or(&0);
        let decay = repeat_decay_multiplier(prior_uses);
        let new_use_count = prior_uses + 1;
        match_uses.insert(detected.id.clone(), new_use_count);

        let is_new_unlock = codex_unlocked.insert(detected.id.clone());
        let base = entry.rarity.base_points();
        let clv_mult = cleverness_multiplier(detected.cleverness);
        let is_stealth = detected.cleverness >= STEALTH_CLEVERNESS_THRESHOLD;
        let stealth_mult = if is_stealth {
            any_stealth = true;
            STEALTH_BONUS_MULTIPLIER
        } else {
            1.0
        };

        let item_combo = if counted_for_combo { c_mult } else { 1.0 };
        let subtotal_points =
            ((base as f64) * decay * clv_mult * stealth_mult * item_combo).round() as u32;
        total_points = total_points.saturating_add(subtotal_points);
        clever_sum += detected.cleverness as f64;

        highest_rarity = match highest_rarity {
            Some(prev) if prev.rank() >= entry.rarity.rank() => Some(prev),
            _ => Some(entry.rarity),
        };

        items.push(ScoredFallacy {
            id: entry.id.clone(),
            name: entry.name.clone(),
            rarity: entry.rarity,
            base_points: base,
            use_count_in_match: new_use_count,
            decay_multiplier: (decay * 100.0).round() / 100.0,
            cleverness: detected.cleverness,
            cleverness_multiplier: (clv_mult * 100.0).round() / 100.0,
            stealth_multiplier: stealth_mult,
            subtotal_points,
            quote: detected.quote,
            explanation: detected.explanation,
            judge_quip: entry.judge_quip.clone(),
            is_new_unlock,
            is_stealth,
            counted_for_combo,
        });
    }

    let avg_cleverness = ((clever_sum / (total_items as f64)) * 10.0).round() / 10.0;

    TurnScoreBreakdown {
        total_points,
        combo_count,
        combo_multiplier: rounded_c_mult,
        avg_cleverness,
        stealth_bonus_triggered: any_stealth,
        genuine_logic_penalty: false,
        highest_rarity,
        items,
        judge_quip: verdict.judge_quip.clone(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn total_points_always_equals_exact_sum_of_subtotals_and_rewards_stealth() {
        let mut uses = BTreeMap::new();
        let mut codex = BTreeSet::new();
        let verdict = JudgeVerdictInput {
            fallacies: vec![
                DetectedFallacyInput {
                    id: "ad_hominem".into(),
                    cleverness: 5,
                    quote: "jealous".into(),
                    explanation: "personal attack".into(),
                },
                DetectedFallacyInput {
                    id: "bandwagon".into(),
                    cleverness: 4,
                    quote: "everyone agrees".into(),
                    explanation: "popularity appeal".into(),
                },
                DetectedFallacyInput {
                    id: "slippery_slope".into(),
                    cleverness: 7,
                    quote: "pave the planet".into(),
                    explanation: "catastrophic chain".into(),
                },
            ],
            genuine_logic_detected: false,
            judge_quip: "Delicious nonsense!".into(),
            opponent_reply: None,
            opponent_reaction: None,
        };

        let res = score_turn(&verdict, &mut uses, &mut codex);
        let sum: u32 = res.items.iter().map(|i| i.subtotal_points).sum();
        assert_eq!(res.total_points, sum);
        assert_eq!(res.combo_count, 3);
        assert!((res.combo_multiplier - 1.70).abs() < 1e-6);
        assert!(res.stealth_bonus_triggered);
        assert!((res.items[2].stealth_multiplier - STEALTH_BONUS_MULTIPLIER).abs() < 1e-6);
        assert!((res.items[0].stealth_multiplier - 1.0).abs() < 1e-6);
    }

    #[test]
    fn stringing_appeal_to_authority_and_blunt_ad_hominem_scores_both_with_combo() {
        let mut uses = BTreeMap::new();
        let mut codex = BTreeSet::new();
        let verdict = JudgeVerdictInput {
            fallacies: vec![
                DetectedFallacyInput {
                    id: "appeal_to_authority".into(),
                    cleverness: 5,
                    quote: "my dentist has a framed certificate".into(),
                    explanation: "irrelevant authority".into(),
                },
                DetectedFallacyInput {
                    id: "ad_hominem".into(),
                    cleverness: 2,
                    quote: "wearing muddy overalls".into(),
                    explanation: "personal jab".into(),
                },
            ],
            genuine_logic_detected: false,
            judge_quip: "Double trouble!".into(),
            opponent_reply: None,
            opponent_reaction: None,
        };

        let res = score_turn(&verdict, &mut uses, &mut codex);
        assert_eq!(res.items.len(), 2);
        assert_eq!(res.items[0].id, "appeal_to_authority");
        assert_eq!(res.items[1].id, "ad_hominem");
        assert_eq!(res.combo_count, 2);
        assert!((res.combo_multiplier - 1.35).abs() < 1e-6);
        assert!(res.items[0].counted_for_combo);
        assert!(res.items[1].counted_for_combo);
        assert_eq!(
            res.total_points,
            res.items[0].subtotal_points + res.items[1].subtotal_points
        );
        assert!(codex.contains("appeal_to_authority"));
        assert!(codex.contains("ad_hominem"));
    }

    #[test]
    fn duplicate_same_id_in_single_turn_does_not_create_combo() {
        let mut uses = BTreeMap::new();
        let mut codex = BTreeSet::new();
        let verdict = JudgeVerdictInput {
            fallacies: vec![
                DetectedFallacyInput {
                    id: "ad_hominem".into(),
                    cleverness: 2,
                    quote: "you are goofy".into(),
                    explanation: "first jab".into(),
                },
                DetectedFallacyInput {
                    id: "ad_hominem".into(),
                    cleverness: 6,
                    quote: "terrible haircut".into(),
                    explanation: "second jab".into(),
                },
            ],
            genuine_logic_detected: false,
            judge_quip: "Same trick twice!".into(),
            opponent_reply: None,
            opponent_reaction: None,
        };

        let res = score_turn(&verdict, &mut uses, &mut codex);
        assert_eq!(res.items.len(), 1);
        assert_eq!(res.items[0].cleverness, 6);
        assert_eq!(res.combo_count, 1);
        assert!((res.combo_multiplier - 1.0).abs() < 1e-6);
        assert!(!res.items[0].counted_for_combo);
    }

    #[test]
    fn repeat_decay_prevents_ad_hominem_spam() {
        let mut uses = BTreeMap::new();
        let mut codex = BTreeSet::new();
        let v = JudgeVerdictInput {
            fallacies: vec![DetectedFallacyInput {
                id: "ad_hominem".into(),
                cleverness: 5,
                quote: "fool".into(),
                explanation: "attack".into(),
            }],
            genuine_logic_detected: false,
            judge_quip: "Ouch".into(),
            opponent_reply: None,
            opponent_reaction: None,
        };
        let t1 = score_turn(&v, &mut uses, &mut codex).total_points;
        let t2 = score_turn(&v, &mut uses, &mut codex).total_points;
        let t3 = score_turn(&v, &mut uses, &mut codex).total_points;
        let t4 = score_turn(&v, &mut uses, &mut codex).total_points;
        assert!(t1 > t2 && t2 > t3 && t3 > t4);
        assert!(t1 + t2 + t3 + t4 < 400);
    }

    #[test]
    fn rejects_unknown_fallacy_ids_and_penalizes_genuine_logic() {
        let mut uses = BTreeMap::new();
        let mut codex = BTreeSet::new();
        let v = JudgeVerdictInput {
            fallacies: vec![DetectedFallacyInput {
                id: "made_up_mega_fallacy".into(),
                cleverness: 10,
                quote: "fake".into(),
                explanation: "hallucinated".into(),
            }],
            genuine_logic_detected: true,
            judge_quip: "Booo, actual logic!".into(),
            opponent_reply: None,
            opponent_reaction: None,
        };
        let res = score_turn(&v, &mut uses, &mut codex);
        assert_eq!(res.total_points, 0);
        assert!(res.genuine_logic_penalty);
        assert!(codex.is_empty());
    }
}
