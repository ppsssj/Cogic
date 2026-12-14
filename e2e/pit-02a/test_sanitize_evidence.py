# Run: python -m unittest discover -s e2e/pit-02a -p "test_*.py"
import json, tempfile, unittest
from pathlib import Path

from sanitize_evidence import SanitizeError, clean, patterns, sanitize

HOME = r"C:\Users\someone"
MAPS = [(HOME, "<home>")]
WORDS = [("someone", "<user>")]


class Sanitize(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.src = self.root / "raw"
        self.src.mkdir()
        (self.src / "a.json").write_text(json.dumps({"path": HOME + r"\x", "n": 1}), encoding="utf-8")
        (self.src / "b.jsonl").write_text('{"p":"c:/users/SomeOne/y"}\n{"p":"by someone"}\n', encoding="utf-8")
        self.before = self.snapshot(self.src)

    def tearDown(self):
        self.tmp.cleanup()

    def snapshot(self, folder):
        return {p.name: p.read_bytes() for p in folder.iterdir()}

    def test_copies_are_clean_counted_and_sources_untouched(self):
        manifest = sanitize(self.src, self.root / "copy", MAPS, WORDS)
        self.assertEqual([e["records"] for e in manifest], [1, 2])
        self.assertEqual(self.snapshot(self.src), self.before)
        for name in ("a.json", "b.jsonl"):
            self.assertNotIn("someone", (self.root / "copy" / name).read_text(encoding="utf-8").lower())
        self.assertEqual(json.loads((self.root / "copy" / "a.json").read_text())["path"], r"<home>\x")

    # Negative control for the PIT-01B loss: output == source truncated files before they were read.
    def test_in_place_is_refused_and_nothing_changes(self):
        for out in (self.src, self.src / "inner", self.root):
            with self.assertRaises(SanitizeError):
                sanitize(self.src, out, MAPS)
        self.assertEqual(self.snapshot(self.src), self.before)

    def test_the_old_pattern_really_loses_data(self):
        victim = self.src / "a.json"
        open(victim, "w", encoding="utf-8").write(clean(open(victim, encoding="utf-8").read(), []))
        self.assertEqual(victim.read_bytes(), b"")

    def test_existing_output_is_not_overwritten(self):
        (self.root / "copy").mkdir()
        with self.assertRaises(SanitizeError):
            sanitize(self.src, self.root / "copy", MAPS)

    def test_bad_input_writes_nothing(self):
        for name, content in (("empty.json", ""), ("broken.jsonl", "{\n"), ("image.png", "x")):
            (self.src / name).write_text(content, encoding="utf-8")
            with self.assertRaises((SanitizeError, ValueError)):
                sanitize(self.src, self.root / "copy", MAPS)
            self.assertFalse((self.root / "copy").exists())
            (self.src / name).unlink()

    def test_a_replacement_that_breaks_json_is_refused(self):
        with self.assertRaises((SanitizeError, ValueError)):
            sanitize(self.src, self.root / "copy", [(HOME, '"')])
        self.assertFalse((self.root / "copy").exists())

    def test_escaped_windows_path_in_json_text(self):
        rules = patterns(MAPS, [])
        self.assertEqual(clean(json.dumps(HOME + r"\z"), rules), '"<home>' + "\\\\" + 'z"')


if __name__ == "__main__":
    unittest.main()
