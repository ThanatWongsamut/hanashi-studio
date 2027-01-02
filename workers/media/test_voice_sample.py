"""Passage selection uses the public example and needs no model or GPU."""

import json
from pathlib import Path
import unittest

from workers.media.voice_sample import passage


class VoiceSampleTests(unittest.TestCase):
    def setUp(self):
        sample = Path(__file__).resolve().parents[2] / "examples/cream-buns/episode.json"
        self.episode = json.loads(sample.read_text(encoding="utf-8"))

    def test_inclusive_range_keeps_original_text_and_reads_counters(self):
        ids, text = passage(self.episode, "s04", "s06")
        self.assertEqual(ids, ["s04", "s05", "s06"])
        self.assertEqual(text, "だから、帰りにふたつ買ったの。ひとつずつ、って思ってたんだよ？でもさ、まだ温かくて……。")
        self.assertIn("二つ", self.episode["lines"][0]["original"])

    def test_single_line_and_nonsequential_ids(self):
        self.episode["lines"][1]["id"] = "extra"
        self.assertEqual(passage(self.episode, "extra", "extra")[0], ["extra"])
        self.assertEqual(passage(self.episode, "s04", "s06")[0], ["s04", "extra", "s06"])

    def test_unknown_reversed_and_duplicate_ids(self):
        for first, last in [("s09", "s04"), ("s06", "s05")]:
            with self.assertRaises(ValueError):
                passage(self.episode, first, last)
        self.episode["lines"][0]["id"] = "s05"
        with self.assertRaisesRegex(ValueError, "distinct"):
            passage(self.episode, "s05", "s07")

    def test_filename_endpoints_cannot_be_paths(self):
        for value in ("dir/s04", r"dir\s04"):
            self.episode["lines"][0]["id"] = value
            with self.assertRaisesRegex(ValueError, "path separators"):
                passage(self.episode, value, "s06")


if __name__ == "__main__":
    unittest.main()
