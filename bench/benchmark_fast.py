import json
import os
import time
import urllib.request

from benchmark_judges import API, API_REVISION, SYSTEM_PROMPT, TEST_CASES, load_key

CONFIGS = [
    ("gemini-3.5-flash-lite", None),
    ("gemini-3.5-flash", {"thinkingBudget": 0}),
    ("gemini-3.8-flash", {"thinkingBudget": 0}),
    ("gemini-3.8-flash", {"thinkingBudget": 256}),
]


def call_cfg(model, thinking, key, case):
    user_msg = f'OPPONENT: "{case["opponent"]}"\nPLAYER: "{case["player"]}"'
    gen_cfg = {
        "temperature": 0.1,
        "responseMimeType": "application/json",
    }
    if thinking is not None:
        gen_cfg["thinkingConfig"] = thinking
    payload = {
        "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": user_msg}]}],
        "generationConfig": gen_cfg,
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
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        dt_ms = (time.perf_counter() - t0) * 1000
        text = "".join(
            p.get("text", "")
            for p in raw.get("candidates", [{}])[0].get("content", {}).get("parts", [])
        ).strip()
        parsed = json.loads(text)
        return True, dt_ms, parsed, None
    except Exception as e:
        dt_ms = (time.perf_counter() - t0) * 1000
        return False, dt_ms, None, str(e)


def main():
    key = load_key()
    for model, thinking in CONFIGS:
        tp = fp = fn = 0
        latencies = []
        json_ok = 0
        decoy_pass = False
        lows, highs, errs = [], [], []
        for case in TEST_CASES:
            ok, dt_ms, parsed, err = call_cfg(model, thinking, key, case)
            latencies.append(dt_ms)
            if not ok or not isinstance(parsed, dict):
                errs.append(f"{case['id']}: {err}")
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
                lows.append(sum(f.get("cleverness", 5) for f in got_list) / len(got_list))
            if case["expected_subtlety"] == "high" and got_list:
                highs.append(sum(f.get("cleverness", 5) for f in got_list) / len(got_list))
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = 2 * prec * rec / (prec + rec) if (prec + rec) else 0.0
        print(json.dumps({
            "model": model,
            "thinking": thinking,
            "f1": round(f1, 3),
            "precision": round(prec, 3),
            "recall": round(rec, 3),
            "decoy_pass": decoy_pass,
            "json_ok": f"{json_ok}/{len(TEST_CASES)}",
            "avg_ms": round(sum(latencies) / len(latencies)),
            "p95_ms": round(sorted(latencies)[int(len(latencies) * 0.9)]),
            "blatant_avg": round(sum(lows) / len(lows), 1) if lows else None,
            "subtle_avg": round(sum(highs) / len(highs), 1) if highs else None,
            "errors": errs[:2],
        }), flush=True)


if __name__ == "__main__":
    main()
