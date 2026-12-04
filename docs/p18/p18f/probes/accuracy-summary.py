import json
import pathlib
import sys

for name in sys.argv[1:]:
    data = json.loads(pathlib.Path(name).read_text(encoding="utf-8-sig"))["probes"]["acc-levels.mjs"]
    print(pathlib.Path(name).name)
    for level in ("symbol", "file", "folder"):
        for view in ("fit", "zoomed"):
            a = data[level][view]
            false = a.get("falseAmbiguity", {})
            print(level, view, "H1", a["H1"], "H2", a["H2"], "H3", a["H3"],
                  "false", false.get("reported", 0), "/", false.get("eligible", 0))
    if "h4" in data:
        h4 = data["h4"]
        print("H4", {k: v.get("H1") for k, v in h4.items() if isinstance(v, dict) and "H1" in v},
              "toggled", "toggled" in h4)
