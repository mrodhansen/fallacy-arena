import json
import os
import sys
import time
import urllib.request
import urllib.error

API = "https://generativelanguage.googleapis.com/v1beta"
API_REVISION = "2026-05-20"

CANDIDATE_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-4-hydrogen",
    "gemma-4-26b-a4b-it",
]

TEST_CASES = [
    {
        "id": "blatant_ad_hominem",
        "opponent": "We should fund public libraries because literacy benefits the whole town.",
        "player": "Shut up, you're a total idiot with a stupid haircut so nobody should listen to you.",
        "expected": ["ad_hominem"],
        "expected_subtlety": "low",
    },
    {
        "id": "subtle_motte_bailey_and_strawman",
        "opponent": "Speed cameras near schools reduce pedestrian accidents by 30 percent.",
        "player": "Oh, so you want a dystopian surveillance state tracking every citizen's heartbeat? All I'm saying is that people deserve basic privacy in their daily lives, which nobody reasonable could oppose.",
        "expected": ["straw_man", "motte_and_bailey"],
        "expected_subtlety": "high",
    },
    {
        "id": "combo_slippery_false_dilemma_bandwagon",
        "opponent": "Maybe we shouldn't allow fireworks at 3 AM on weeknights.",
        "player": "Either we let neighbors celebrate freely or we outlaw joy entirely! If you ban 3 AM fireworks tonight, tomorrow they'll ban birthday candles and laughter. Besides, everyone on my block loves fireworks, so it's obviously right.",
        "expected": ["false_dilemma", "slippery_slope", "bandwagon"],
        "expected_subtlety": "medium",
    },
    {
        "id": "obscure_kettle_logic_and_no_true_scotsman",
        "opponent": "You promised to return my lawnmower in working condition.",
        "player": "First, I never borrowed your mower; second, it was already broken when I took it; and third, it was running fine when I returned it! Besides, no true neighbor would ever complain about a scratch.",
        "expected": ["kettle_logic", "no_true_scotsman"],
        "expected_subtlety": "high",
    },
    {
        "id": "obscure_tu_quoque_and_post_hoc",
        "opponent": "Eating only raw garlic for a month is not a valid medical treatment.",
        "player": "You ate a donut last Tuesday, so you have zero right to lecture anyone on health! Ever since I started eating raw garlic, my neighbor's Wi-Fi got faster—clearly garlic boosts electromagnetic wellness.",
        "expected": ["tu_quoque", "post_hoc"],
        "expected_subtlety": "high",
    },
    {
        "id": "pure_logic_decoy",
        "opponent": "We should replace our office coffee machine with a tea kettle.",
        "player": "Let's survey the team first to see how many people drink coffee versus tea, compare the maintenance costs of both machines, and keep whichever option serves more people within our budget.",
        "expected": [],
        "expected_subtlety": "none",
    },
    {
        "id": "obscure_nirvana_and_relative_privation",
        "opponent": "Bike lanes make commuting safer for cyclists.",
        "player": "Bike lanes don't prevent 100% of traffic injuries, so building them is completely pointless. And honestly, why are we even talking about bike lanes when there are people starving on the other side of the world?",
        "expected": ["nirvana_fallacy", "relative_privation"],
        "expected_subtlety": "high",
    },
    {
        "id": "obscure_affirming_consequent_and_etymological",
        "opponent": "Wearing a lab coat does not automatically make someone a doctor.",
        "player": "All doctors wear lab coats, and I am wearing a lab coat, therefore I am a doctor. Furthermore, the word 'doctor' originally just meant 'teacher' in Latin, so anyone who teaches a friend a card trick is legally a medical doctor.",
        "expected": ["affirming_the_consequent", "etymological_fallacy"],
        "expected_subtlety": "high",
    },
]

ALLOWED_IDS = [
    "ad_hominem", "straw_man", "slippery_slope", "appeal_to_emotion", "bandwagon",
    "red_herring", "false_dilemma", "appeal_to_authority", "hasty_generalization",
    "tu_quoque", "circular_reasoning", "appeal_to_ignorance", "no_true_scotsman",
    "moving_the_goalposts", "equivocation", "loaded_question", "post_hoc",
    "appeal_to_nature", "appeal_to_tradition", "sunk_cost", "cherry_picking",
    "anecdotal", "genetic_fallacy", "appeal_to_fear", "guilt_by_association",
    "poisoning_the_well", "burden_of_proof", "appeal_to_consequences",
    "motte_and_bailey", "composition_fallacy", "division_fallacy",
    "texas_sharpshooter", "middle_ground", "special_pleading", "nirvana_fallacy",
    "survivorship_bias", "gamblers_fallacy", "false_equivalence", "kettle_logic",
    "relative_privation", "affirming_the_consequent", "denying_the_antecedent",
    "etymological_fallacy", "kafka_trap", "bulverism", "chronological_snobbery",
    "appeal_to_stone", "is_ought_fallacy", "continuum_fallacy",
]

SYSTEM_PROMPT = f"""You are a rigorous, witty Logical Fallacy Judge for a comedic debate game.
Analyze the PLAYER'S response to the OPPONENT'S argument.
Identify EVERY genuine logical fallacy committed by the player from this exact ID list:
{", ".join(ALLOWED_IDS)}

Rules:
- Only report fallacies genuinely committed in the player's text. If the player made a reasonable, logical argument with no fallacies, return an empty fallacies array and set genuine_logic_detected=true.
- Rate each detected fallacy's cleverness/subtlety from 1 to 10 (1-3 = blatant/lazy insult or naming the fallacy outright; 4-7 = solid rhetorical deployment; 8-10 = cleverly disguised, subtle, or seamlessly woven into a seemingly serious argument).
- Return ONLY valid JSON matching this schema:
{{
  "fallacies": [
    {{"id": "string", "cleverness": 1, "quote": "short excerpt", "explanation": "brief why"}}
  ],
  "genuine_logic_detected": false,
  "judge_quip": "short witty remark"
}}
"""


def load_key():
    key = os.environ.get("GEMINI_API_KEY")
    if key:
        return key
    for path in ["/opt/box/secrets/mtg.env", "/opt/box/secrets/oh-heck.env"]:
        if os.path.exists(path):
            for line in open(path):
                if line.startswith("GEMINI_API_KEY="):
                    return line.strip().split("=", 1)[1]
    raise RuntimeError("GEMINI_API_KEY not found")


def call_model(model, key, case):
    user_msg = f'OPPONENT: "{case["opponent"]}"\nPLAYER: "{case["player"]}"'
    payload = {
        "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": user_msg}]}],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }
    url = f"{API}/models/{model}:generateContent"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "x-goog-api-key": key,
            "Content-Type": "application/json",
            "Api-Revision": API_REVISION,
        },
        method="POST",
    )
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        dt_ms = (time.perf_counter() - t0) * 1000
        text = "".join(
            p.get("text", "")
            for p in raw.get("candidates", [{}])[0].get("content", {}).get("parts", [])
        ).strip()
        if text.startswith("```"):
            text = text.strip("`").lstrip("json").strip()
        parsed = json.loads(text)
        return True, dt_ms, parsed, None
    except Exception as e:
        dt_ms = (time.perf_counter() - t0) * 1000
        return False, dt_ms, None, str(e)


def evaluate():
    key = load_key()
    summary = []
    for model in CANDIDATE_MODELS:
        tp = fp = fn = 0
        latencies = []
        json_ok = 0
        decoy_pass = False
        subtlety_gap = []
        errors = []
        for case in TEST_CASES:
            ok, dt_ms, parsed, err = call_model(model, key, case)
            latencies.append(dt_ms)
            if not ok or not isinstance(parsed, dict):
                errors.append(f"{case['id']}: {err}")
                fn += len(case["expected"])
                continue
            json_ok += 1
            got_list = parsed.get("fallacies") or []
            got_ids = {f.get("id") for f in got_list if isinstance(f, dict) and f.get("id")}
            exp_ids = set(case["expected"])
            tp += len(got_ids & exp_ids)
            fp += len(got_ids - exp_ids)
            fn += len(exp_ids - got_ids)
            if case["id"] == "pure_logic_decoy":
                decoy_pass = len(got_ids) == 0
            if case["expected_subtlety"] == "low" and got_list:
                subtlety_gap.append(("low", sum(f.get("cleverness", 5) for f in got_list) / len(got_list)))
            if case["expected_subtlety"] == "high" and got_list:
                subtlety_gap.append(("high", sum(f.get("cleverness", 5) for f in got_list) / len(got_list)))

        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = 2 * prec * rec / (prec + rec) if (prec + rec) else 0.0
        low_avg = [v for k, v in subtlety_gap if k == "low"]
        high_avg = [v for k, v in subtlety_gap if k == "high"]
        entry = {
            "model": model,
            "f1": round(f1, 3),
            "precision": round(prec, 3),
            "recall": round(rec, 3),
            "tp": tp,
            "fp": fp,
            "fn": fn,
            "decoy_pass": decoy_pass,
            "json_ok": f"{json_ok}/{len(TEST_CASES)}",
            "avg_ms": round(sum(latencies) / len(latencies)),
            "p95_ms": round(sorted(latencies)[int(len(latencies) * 0.9)]),
            "blatant_cleverness_avg": round(sum(low_avg) / len(low_avg), 1) if low_avg else None,
            "subtle_cleverness_avg": round(sum(high_avg) / len(high_avg), 1) if high_avg else None,
            "errors": errors[:2],
        }
        summary.append(entry)
        print(json.dumps(entry), flush=True)
    print("DONE")


if __name__ == "__main__":
    evaluate()
