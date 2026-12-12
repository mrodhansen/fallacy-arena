use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

const FALLACIES_JSON: &str = include_str!("../../../data/fallacies.json");
const STORY_OPPONENTS_JSON: &str = include_str!("../../../data/story_opponents.json");
const FREEPLAY_JSON: &str = include_str!("../../../data/freeplay.json");
const BARKS_JSON: &str = include_str!("../../../data/barks.json");

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Rarity {
    Common,
    Uncommon,
    Rare,
    Arcane,
    Mythic,
}

impl Rarity {
    pub fn base_points(self) -> u32 {
        match self {
            Rarity::Common => 100,
            Rarity::Uncommon => 200,
            Rarity::Rare => 350,
            Rarity::Arcane => 550,
            Rarity::Mythic => 800,
        }
    }

    pub fn rgb(self) -> (u8, u8, u8) {
        match self {
            Rarity::Common => (78, 226, 255),   // Electric cyan
            Rarity::Uncommon => (62, 212, 122), // Verdant emerald
            Rarity::Rare => (59, 139, 255),     // Cobalt sapphire
            Rarity::Arcane => (176, 92, 255),   // Royal amethyst
            Rarity::Mythic => (255, 184, 46),   // Solar gold
        }
    }

    pub fn rank(self) -> u8 {
        match self {
            Rarity::Common => 1,
            Rarity::Uncommon => 2,
            Rarity::Rare => 3,
            Rarity::Arcane => 4,
            Rarity::Mythic => 5,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FallacyEntry {
    pub id: String,
    pub name: String,
    pub latin_or_alias: String,
    pub rarity: Rarity,
    pub base_points: u32,
    pub short_def: String,
    pub example: String,
    pub detection_cue: String,
    pub subtle_tip: String,
    pub judge_quip: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RoundLead {
    Opponent,
    Player,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoryRound {
    pub round: u32,
    pub lead: RoundLead,
    pub stance: String,
    pub spiel: String,
    pub hint_fallacy_id: String,
    pub hint_prompt: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FallacyReaction {
    pub fallacy_id: String,
    pub rebuttal: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OpponentReactions {
    pub opponent_id: String,
    pub by_fallacy: Vec<FallacyReaction>,
    pub on_combo: Vec<String>,
    pub on_genuine_logic: Vec<String>,
    pub on_stealth_hit: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoryOpponent {
    pub id: String,
    pub tier: u32,
    pub name: String,
    pub title: String,
    pub venue: String,
    pub target_score: u32,
    pub exchanges_per_round: u32,
    pub topic: String,
    pub question: String,
    pub opponent_position: String,
    pub player_position: String,
    pub bio: String,
    pub intro_line: String,
    pub ai_system_prompt: String,
    pub rounds: Vec<StoryRound>,
    pub victory_line: String,
    pub defeat_line: String,
    pub visual_prompt_notes: String,
    pub reactions: OpponentReactions,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FreePlayTopic {
    pub title: String,
    pub stance_side: String,
    pub opponent_position: String,
    pub player_position: String,
    pub opponent_opening: String,
    pub suggested_angle: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TopicPack {
    pub pack_id: String,
    pub pack_name: String,
    pub topics: Vec<FreePlayTopic>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiPersona {
    pub id: String,
    pub name: String,
    pub title: String,
    pub target_score: u32,
    pub system_prompt: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FreePlayData {
    pub topic_packs: Vec<TopicPack>,
    pub personas: Vec<AiPersona>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrowdBarks {
    pub combo_cheers: Vec<String>,
    pub stealth_gasps: Vec<String>,
    pub logic_boos: Vec<String>,
    pub clutch_victory: Vec<String>,
}

pub struct Catalog {
    pub fallacies: Vec<FallacyEntry>,
    pub opponents: Vec<StoryOpponent>,
    pub freeplay: FreePlayData,
    pub barks: CrowdBarks,
}

static CATALOG: OnceLock<Catalog> = OnceLock::new();

pub fn catalog() -> &'static Catalog {
    CATALOG.get_or_init(|| {
        let fallacies: Vec<FallacyEntry> =
            serde_json::from_str(FALLACIES_JSON).expect("valid embedded fallacies.json");
        let opponents: Vec<StoryOpponent> =
            serde_json::from_str(STORY_OPPONENTS_JSON).expect("valid embedded story_opponents.json");
        let freeplay: FreePlayData =
            serde_json::from_str(FREEPLAY_JSON).expect("valid embedded freeplay.json");
        let barks: CrowdBarks =
            serde_json::from_str(BARKS_JSON).expect("valid embedded barks.json");
        Catalog {
            fallacies,
            opponents,
            freeplay,
            barks,
        }
    })
}

pub fn find_fallacy(id: &str) -> Option<&'static FallacyEntry> {
    catalog().fallacies.iter().find(|f| f.id == id)
}

pub fn find_opponent(id: &str) -> Option<&'static StoryOpponent> {
    catalog().opponents.iter().find(|o| o.id == id)
}

pub fn find_persona(id: &str) -> Option<&'static AiPersona> {
    catalog().freeplay.personas.iter().find(|p| p.id == id)
}

pub fn raw_fallacies_json() -> &'static str {
    FALLACIES_JSON
}

pub fn raw_story_opponents_json() -> &'static str {
    STORY_OPPONENTS_JSON
}

pub fn raw_freeplay_json() -> &'static str {
    FREEPLAY_JSON
}
