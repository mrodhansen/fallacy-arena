#!/usr/bin/env python3
"""
Upgrade data/story_opponents.json to Astra 6.3's crisp theatrical courtroom structure:
- Clear neutral debate question, opponent_position, and player_position per case
- Punchy 18-38 word single-claim comic spiels for all 24 rounds
- Per-round contextual hint_fallacy_id and hint_prompt
- Crisp 3-9 word reaction outbursts so reactions pop cleanly in a speech bubble without cluttering the next argument
"""

import json
from pathlib import Path

STORY_PATH = Path("/Users/mrodhansen/projects/fallacy-arena/data/story_opponents.json")

UPGRADES = {
    "barnaby": {
        "question": "Is soup just wet salad?",
        "opponent_position": "Soup is drowned salad and spoons are a scam.",
        "player_position": "Defend soup and the humble spoon.",
        "rounds": [
            {
                "round": 1,
                "stance": "Soup Is Just Drowned Salad",
                "spiel": "Carrots, onions, herbs, water. That's a salad that fell in a creek! Explain why I'm paying three coppers for it.",
                "hint_fallacy_id": "ad_hominem",
                "hint_prompt": "Question Barnaby's taste or motives: \"Only someone who has never mastered a bowl would say...\"",
            },
            {
                "round": 2,
                "stance": "Spoons Are Tiny Dishonest Shovels",
                "spiel": "An honest farmer drinks straight from the bowl. A spoon is just a tiny shovel invented to sell you more metal!",
                "hint_fallacy_id": "appeal_to_tradition",
                "hint_prompt": "Cite ancient custom: \"Civilized people have used spoons for ten thousand years, so...\"",
            },
            {
                "round": 3,
                "stance": "Big Silverware Controls The Tavern",
                "spiel": "My cousin bought a soup spoon. Two weeks later, his goat ate the roof. Coincidence? That's what Big Silverware wants you to think.",
                "hint_fallacy_id": "straw_man",
                "hint_prompt": "Exaggerate his point wildly: \"So you want to ban all silverware and make us eat with our elbows?\"",
            },
            {
                "round": 4,
                "stance": "Choose Dry Crunch Or Tyranny",
                "spiel": "Either you admit soup is wet salad, or you're working for the Spoon Guild. Which is it, city slicker?",
                "hint_fallacy_id": "slippery_slope",
                "hint_prompt": "Predict culinary doom: \"If we call soup salad today, tomorrow the ocean is a smoothie and...\"",
            },
        ],
        "on_combo": [
            "Whoa there—my head's spinning like a windmill!",
            "Hold on, that's three kinds of nonsense at once!",
            "Wait a second—you're talking circles around my turnips!",
        ],
        "on_genuine_logic": [
            "Hey, that actually made sense! Boring!",
            "Real logic? Even I can beat a straight answer!",
            "That sounded way too reasonable for this tavern!",
        ],
        "on_stealth_hit": [
            "Wait... that sounded smart! Did you just trick me?",
            "Hold my mug—something sneaky just slipped past me!",
            "Darn it, why did I almost nod along to that?!",
        ],
    },
    "brenda": {
        "question": "Should lawns be allowed above 2.4 inches?",
        "opponent_position": "Tall grass will destroy civilization.",
        "player_position": "Defend everyone's right to an overgrown lawn.",
        "rounds": [
            {
                "round": 1,
                "stance": "The Ruler Never Lies",
                "spiel": "My calipers don't lie. Your grass is 2.5 inches tall. That's a tenth of an inch between this neighborhood and barbarism.",
                "hint_fallacy_id": "ad_hominem",
                "hint_prompt": "Attack Brenda's obsession: \"Only someone with way too much free time and a ruler fetish...\"",
            },
            {
                "round": 2,
                "stance": "First Grass, Then Anarchy",
                "spiel": "Allow one extra inch of grass today, and by Friday raccoons will be running an illegal casino in your driveway!",
                "hint_fallacy_id": "slippery_slope",
                "hint_prompt": "Out-escalate her panic: \"If you force us to trim today, tomorrow you'll pave over the sun...\"",
            },
            {
                "round": 3,
                "stance": "History Punishes Shaggy Lawns",
                "spiel": "Rome fell. Do you know how many Roman lawn inspectors survived? Exactly. Learn from history.",
                "hint_fallacy_id": "bandwagon",
                "hint_prompt": "Claim universal support: \"Everyone on Oak Street secretly loves wild dandelions, so...\"",
            },
            {
                "round": 4,
                "stance": "Trim Or Face Doom",
                "spiel": "Everyone on Sycamore Court supports my petition. Well, four people and my husband Gerald. That's practically unanimous.",
                "hint_fallacy_id": "no_true_scotsman",
                "hint_prompt": "Redefine neighborliness: \"No true neighbor would ever measure another person's clover!\"",
            },
        ],
        "on_combo": [
            "My brass calipers are shaking!",
            "That's three bylaw violations in a single breath!",
            "Gerald, grab the clipboard—this is pure anarchy!",
        ],
        "on_genuine_logic": [
            "Finally, an orderly point I can easily fine!",
            "Actual reasoning? That violates Section 4B of fun!",
            "How refreshingly dull—and utterly powerless!",
        ],
        "on_stealth_hit": [
            "Wait... did you just cite fake bylaws with a straight face?!",
            "My glasses fogged up—that sounded eerily official!",
            "Hold on, I almost stamped that approved!",
        ],
    },
    "chadwick": {
        "question": "Should every hobby make money?",
        "opponent_position": "Unmonetized fun is wasted capital.",
        "player_position": "Defend doing things purely for fun.",
        "rounds": [
            {
                "round": 1,
                "stance": "Unmonetized Joy Is Wasted Capital",
                "spiel": "You spent Saturday painting for fun? Fascinating. What was your return on investment? And please don't say happiness.",
                "hint_fallacy_id": "tu_quoque",
                "hint_prompt": "Flip it back as hypocrisy: \"You spent three hours arguing in a bowtie—how much did that pay?\"",
            },
            {
                "round": 2,
                "stance": "Friendship Needs Quarterly Reviews",
                "spiel": "My friendships improved dramatically once I introduced quarterly performance reviews. The three remaining friends are incredibly productive.",
                "hint_fallacy_id": "motte_and_bailey",
                "hint_prompt": "Make a wild claim, then retreat safely: \"Spreadsheets ruin souls! All I'm saying is people deserve a weekend.\"",
            },
            {
                "round": 3,
                "stance": "Sleep And Hobbies Are Arbitrage",
                "spiel": "Eight hours of sleep? That's eight hours your competitors are using to monetize their pottery podcasts.",
                "hint_fallacy_id": "appeal_to_nature",
                "hint_prompt": "Invoke nature: \"Wolves and dolphins don't have side hustles, so unpaid hobbies are naturally superior!\"",
            },
            {
                "round": 4,
                "stance": "Optimize Your Soul Or Perish",
                "spiel": "Either turn your hobbies into income streams or admit you're deliberately sabotaging your future self.",
                "hint_fallacy_id": "false_dilemma",
                "hint_prompt": "Force an absurd binary back: \"Either we relax for free or we become joyless spreadsheet robots!\"",
            },
        ],
        "on_combo": [
            "Wait—my KPI dashboard can't track this much nonsense!",
            "Hold on, you're stacking fallacies faster than my deck!",
            "Uh—ackshually—my bowtie is spinning!",
        ],
        "on_genuine_logic": [
            "Well actually, a coherent point is super easy to refute!",
            "Real logic? Zero synergy, zero points!",
            "Nice spreadsheet-free fact—completely harmless!",
        ],
        "on_stealth_hit": [
            "Wait... did you just beat me using my own tone?!",
            "Hold on, I need to check my notecards—was that a trap?!",
            "Whoa, that sounded like a TED Talk of pure chaos!",
        ],
    },
    "rex": {
        "question": "Does loud confidence matter more than facts?",
        "opponent_position": "Volume beats facts every time.",
        "player_position": "Defend facts against loud confidence.",
        "rounds": [
            {
                "round": 1,
                "stance": "Volume Equals Undeniable Truth",
                "spiel": "If facts were so convincing, why do I have to shout over the people presenting them? Answer me that!",
                "hint_fallacy_id": "loaded_question",
                "hint_prompt": "Trap him in a loaded question: \"When did you first stop caring whether your viewers get lied to?\"",
            },
            {
                "round": 2,
                "stance": "Charts Are Just Fancy Excuses",
                "spiel": "My opponent brought a chart. You know who else needs charts? People who can't win an argument with their face.",
                "hint_fallacy_id": "appeal_to_authority",
                "hint_prompt": "Cite an irrelevant celebrity or title: \"My dentist has a framed diploma and he agrees with charts!\"",
            },
            {
                "round": 3,
                "stance": "Fact-Checking Leads To Chaos",
                "spiel": "Fact-check one statement and suddenly everyone wants evidence. Then what? Silence? Reading? Civilization can't survive that!",
                "hint_fallacy_id": "relative_privation",
                "hint_prompt": "Dismiss his worry with a bigger crisis: \"Why whine about fact-checking when asteroids could hit Earth?!\"",
            },
            {
                "round": 4,
                "stance": "My Chyron Cannot Be Wrong",
                "spiel": "The screen behind me says I'm right. It's in enormous red letters. How much more verification could you possibly need?",
                "hint_fallacy_id": "circular_reasoning",
                "hint_prompt": "Argue in a circle: \"Facts are better because verified truth is inherently more factual than shouting!\"",
            },
        ],
        "on_combo": [
            "CUT TO COMMERCIAL! MY EARPIECE IS SPARKING!",
            "BREAKING NEWS: THAT COMBO JUST SHATTERED MY TELEPROMPTER!",
            "THE RATINGS ARE SPIKING AND MY HAIR WON'T STAY DOWN!",
        ],
        "on_genuine_logic": [
            "BOOO! REAL FACTS PUT THE AUDIENCE TO SLEEP!",
            "Nobody tunes in for calm, balanced reasoning!",
            "Dead air! Bring me drama, not sensible points!",
        ],
        "on_stealth_hit": [
            "Wait—that sounded prime-time ready! Who wrote your copy?!",
            "My producer is screaming—that spin was smoother than mine!",
            "Whoa, you slipped pure sophistry past live television!",
        ],
    },
    "evelyn": {
        "question": "Can ordinary people prove chairs exist?",
        "opponent_position": "Chairs are merely unproven sensory rumors.",
        "player_position": "Convince her that chairs are real.",
        "rounds": [
            {
                "round": 1,
                "stance": "Seats Are Merely Sensory Rumors",
                "spiel": "You claim to see a chair. I claim you're experiencing an arrangement of sensations with suspiciously convenient lumbar support.",
                "hint_fallacy_id": "ad_lapidem",
                "hint_prompt": "Dismiss her view as absurd without proof: \"Doubting chairs is patently ridiculous—just sit down!\"",
            },
            {
                "round": 2,
                "stance": "Only Tenured PhDs Understand Wood",
                "spiel": "Have you published a peer-reviewed paper on sitting? Then forgive me if I decline your amateur assessment of furniture.",
                "hint_fallacy_id": "genetic_fallacy",
                "hint_prompt": "Dismiss her claim by its origin: \"That idea came from a dusty ivory tower, so it can't be true!\"",
            },
            {
                "round": 3,
                "stance": "Accepting Chairs Causes Chaos",
                "spiel": "Accept chairs without proof and tomorrow we'll be accepting stools. By Thursday, someone will have legitimized the beanbag.",
                "hint_fallacy_id": "kettle_logic",
                "hint_prompt": "Stack contradictory excuses: \"First, chairs are obviously real; second, I'm standing; third, your chair broke!\"",
            },
            {
                "round": 4,
                "stance": "I Alone Am Real Here",
                "spiel": "I can establish my own existence. Your existence remains uncertain. Your chair is considerably further down the list.",
                "hint_fallacy_id": "affirming_the_consequent",
                "hint_prompt": "Flip cause and effect: \"If chairs exist, people sit down. You're sitting right now, therefore chairs exist!\"",
            },
        ],
        "on_combo": [
            "My monocle just shattered from pure illogic!",
            "Good heavens—three textbook fallacies in one breath!",
            "My leather tome is smoking! Stop this sophistry!",
        ],
        "on_genuine_logic": [
            "A valid premise? How tediously academic—zero points!",
            "Finally, sound epistemology—which loses you this court!",
            "Actual philosophy? The crowd is yawning!",
        ],
        "on_stealth_hit": [
            "Wait... that sounded eerily like Kant—and utterly wrong!",
            "Dreadful! You hid a fallacy beneath immaculate diction!",
            "My word, I nearly cited that in my next monograph!",
        ],
    },
    "aristotle_ix": {
        "question": "Should only pure deduction be allowed in court?",
        "opponent_position": "Only flawless deductive logic may stand.",
        "player_position": "Defend messy human reasoning.",
        "rounds": [
            {
                "round": 1,
                "stance": "Syllogisms Alone Shall Stand",
                "spiel": "Present your premises. State your conclusion. If one does not necessarily follow from the other, why are you still speaking?",
                "hint_fallacy_id": "bulverism",
                "hint_prompt": "Skip refuting and explain why he's wrong: \"You only worship deduction because marble statues have no feelings!\"",
            },
            {
                "round": 2,
                "stance": "Banish Emotion From The Forum",
                "spiel": "You appeal to compassion. How charming. Shall we invite a particularly moving sunset to preside over the court?",
                "hint_fallacy_id": "chronological_snobbery",
                "hint_prompt": "Dismiss old ideas by age: \"Deductive syllogisms are 2,300 years old—nobody modern uses ancient marble math!\"",
            },
            {
                "round": 3,
                "stance": "One Flaw Ruins All Truth",
                "spiel": "One defective inference compromises your entire argument. Would you cross a bridge whose architect occasionally guessed?",
                "hint_fallacy_id": "nirvana_fallacy",
                "hint_prompt": "Reject imperfection outright: \"Since pure deduction can't solve every messy lunch order, logic is completely useless!\"",
            },
            {
                "round": 4,
                "stance": "Submit To Deductive Perfection",
                "spiel": "Choose. Submit to the perfection of deduction, or confess that every argument you've ever made was an elaborate shrug.",
                "hint_fallacy_id": "quaternio_terminorum",
                "hint_prompt": "Shift a word's meaning mid-syllogism: \"Nothing is better than pure logic; a bad pun is better than nothing...\"",
            },
        ],
        "on_combo": [
            "IMPOSSIBLE! My gilded laurels are trembling!",
            "Such brazen multi-tiered sophistry shakes the heavens!",
            "My celestial scales are tipping into pure chaos!",
        ],
        "on_genuine_logic": [
            "A sound syllogism! Commendable—and worth zero points!",
            "You reasoned honestly! The Tribunal docks your clock!",
            "Valid deduction earns my respect and the crowd's boos!",
        ],
        "on_stealth_hit": [
            "Sublime deceit! Even my marble brow furrowed!",
            "You wrapped dark rhetoric in silken prose!",
            "A phantom fallacy! I nearly applauded that premise!",
        ],
    },
}


def shorten_reaction(text: str) -> str:
    # Keep first punchy sentence, capped cleanly around 9-11 words
    for sep in ("! ", "? ", ". "):
        if sep in text:
            first = text.split(sep, 1)[0] + sep.strip()
            if len(first) <= 72:
                return first
    if len(text) <= 72:
        return text
    words = text.split()[:10]
    return " ".join(words).rstrip(",;:") + "!"


def main():
    data = json.loads(STORY_PATH.read_text())
    for opp in data:
        oid = opp["id"]
        spec = UPGRADES[oid]
        opp["question"] = spec["question"]
        opp["opponent_position"] = spec["opponent_position"]
        opp["player_position"] = spec["player_position"]
        opp["rounds"] = spec["rounds"]
        opp["reactions"]["on_combo"] = spec["on_combo"]
        opp["reactions"]["on_genuine_logic"] = spec["on_genuine_logic"]
        opp["reactions"]["on_stealth_hit"] = spec["on_stealth_hit"]
        for item in opp["reactions"]["by_fallacy"]:
            item["rebuttal"] = shorten_reaction(item["rebuttal"])

    STORY_PATH.write_text(json.dumps(data, indent=2) + "\n")
    print(f"Upgraded {len(data)} story opponents and {sum(len(o['rounds']) for o in data)} crisp rounds.")


if __name__ == "__main__":
    main()
