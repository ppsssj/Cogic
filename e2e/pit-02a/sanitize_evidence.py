"""PIT-02A: make de-identified COPIES of evidence files. The source is never written.

usage: python sanitize_evidence.py SRC_DIR NEW_OUT_DIR --map "<real path>=<label>" [--map ...] [--word "<name>=<label>"]
Text files (.json .jsonl .log .txt) only; anything else is refused. NEW_OUT_DIR must not exist and must not
be inside SRC_DIR (or contain it). manifest.json records SHA-256 before/after and record counts.
"""
import argparse, hashlib, json, re, shutil, sys, tempfile
from pathlib import Path

TEXT = {".json", ".jsonl", ".log", ".txt"}
SEP = r"(?:\\\\|\\|/)"  # JSON-escaped backslash, backslash, slash


class SanitizeError(Exception):
    pass


def patterns(maps, words):
    out = []
    for real, label in sorted(maps, key=lambda m: -len(m[0])):  # longest path first
        parts = [re.escape(p) for p in re.split(r"[\\/]+", real) if p]
        out.append((re.compile(SEP.join(parts), re.IGNORECASE), label))
    for word, label in words:
        out.append((re.compile(r"(?<![A-Za-z0-9])" + re.escape(word) + r"(?![A-Za-z0-9])"), label))
    return out


def clean(text, rules):
    for rx, label in rules:
        text = rx.sub(lambda _m, label=label: label, text)
    return text


def shape(value):
    """Structure without string contents: keys, types, array lengths, numbers and booleans."""
    if isinstance(value, dict):
        return [(k, shape(v)) for k, v in value.items()]
    if isinstance(value, list):
        return [shape(v) for v in value]
    return "str" if isinstance(value, str) else value


def records(path, text, rules=()):
    if path.suffix == ".json":
        return [json.loads(text)]
    if path.suffix == ".jsonl":
        return [json.loads(line) for line in text.splitlines() if line.strip()]
    return text.splitlines()


def sanitize(src, out, maps, words=()):
    src, out = Path(src).resolve(), Path(out).resolve()
    if not src.is_dir():
        raise SanitizeError(f"source is not a directory: {src.name}")
    if out == src or src in out.parents or out in src.parents:
        raise SanitizeError("output must be a separate directory, not the source, inside it or around it")
    if out.exists():
        raise SanitizeError("output already exists; refusing to overwrite")
    files = sorted(p for p in src.rglob("*") if p.is_file())
    if not files:
        raise SanitizeError("source has no files")
    rules = patterns(maps, words)
    staged, manifest = {}, []
    for path in files:  # everything is read and validated before anything is written
        name = path.relative_to(src).as_posix()
        if path.suffix not in TEXT:
            raise SanitizeError(f"not a text evidence file: {name}")
        raw = path.read_bytes()
        if not raw.strip():
            raise SanitizeError(f"empty source file: {name}")
        text = raw.decode("utf-8-sig")
        result = clean(text, rules)
        before, after = records(path, text), records(path, result)
        if len(before) != len(after):
            raise SanitizeError(f"record count changed: {name}")
        if path.suffix in {".json", ".jsonl"} and shape(before) != shape(after):
            raise SanitizeError(f"structure changed: {name}")
        if any(rx.search(result) for rx, _ in rules):
            raise SanitizeError(f"identifier left after replacement: {name}")
        data = result.encode("utf-8")
        staged[name] = data
        manifest.append({"file": name, "records": len(after), "sourceSha256": hashlib.sha256(raw).hexdigest(),
                         "copySha256": hashlib.sha256(data).hexdigest(), "replaced": result != text})
    temp = Path(tempfile.mkdtemp(dir=out.parent, prefix=".sanitize-"))
    try:
        for name, data in staged.items():
            (temp / name).parent.mkdir(parents=True, exist_ok=True)
            (temp / name).write_bytes(data)
        for entry in manifest:
            if hashlib.sha256((temp / entry["file"]).read_bytes()).hexdigest() != entry["copySha256"]:
                raise SanitizeError(f"copy verification failed: {entry['file']}")
            if hashlib.sha256((src / entry["file"]).read_bytes()).hexdigest() != entry["sourceSha256"]:
                raise SanitizeError(f"source changed during the run: {entry['file']}")
        (temp / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n", encoding="utf-8")
        temp.rename(out)
    finally:
        shutil.rmtree(temp, ignore_errors=True)
    return manifest


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("out")
    ap.add_argument("--map", action="append", default=[])
    ap.add_argument("--word", action="append", default=[])
    a = ap.parse_args(argv)
    pair = lambda s: tuple(s.rsplit("=", 1))
    manifest = sanitize(a.src, a.out, [pair(m) for m in a.map], [pair(w) for w in a.word])
    print(f"{len(manifest)} files, {sum(e['records'] for e in manifest)} records, sources unchanged")


if __name__ == "__main__":
    try:
        main()
    except (SanitizeError, ValueError) as error:
        sys.exit(f"refused: {error}")
