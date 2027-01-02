"""Offline checks for voice auditions with the public script and temporary files."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock

from workers.media.voice_sample import passage, publish_take


class VoiceSampleTests(unittest.TestCase):
    def setUp(self):
        sample = Path(__file__).resolve().parents[2] / "examples/cream-buns/episode.json"
        self.episode = json.loads(sample.read_text(encoding="utf-8"))

    def test_inclusive_range_uses_the_saved_readings_with_punctuation(self):
        ids, text = passage(self.episode, "s04", "s06")
        self.assertEqual(ids, ["s04", "s05", "s06"])
        self.assertEqual(text, "だから、かえりにふたつかったの。ひとつずつ、っておもってたんだよ？でもさ、まだあったかくて……。")
        self.assertIn("二つ", self.episode["lines"][0]["original"])

    def test_context_distinguishes_the_counter_from_a_longer_word(self):
        first, second = self.episode["lines"][:2]
        first.update(original="もう一回。", reading="もういっかい。")
        second.update(original="一回り大きいパンだよ。", reading="ひとまわりおおきいパンだよ。")
        self.assertEqual(passage(self.episode, "s04", "s05")[1], "もういっかい。ひとまわりおおきいパンだよ。")
        self.assertEqual(second["original"], "一回り大きいパンだよ。")

    def test_missing_or_blank_reading_identifies_the_line(self):
        line = self.episode["lines"][1]
        del line["reading"]
        with self.assertRaisesRegex(ValueError, "s05"):
            passage(self.episode, "s04", "s06")
        line["reading"] = "  "
        with self.assertRaisesRegex(ValueError, "s05"):
            passage(self.episode, "s05", "s05")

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


class TakeTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.target = Path(folder.name) / "take.wav"
        self.sidecar = self.target.with_suffix(".json")
        self.data = dict(text="ひとまわり。", rate=24000)
        self.write_audio = Mock(side_effect=lambda path, *args, **kwargs: path.write_bytes(b"new audio"))

    def publish(self):
        publish_take(self.target, [0.1], self.data, self.write_audio)

    def test_complete_take_preserves_audio_and_metadata(self):
        self.publish()
        self.assertEqual(self.target.read_bytes(), b"new audio")
        self.assertEqual(json.loads(self.sidecar.read_text(encoding="utf-8")), self.data)
        self.assertEqual(set(self.target.parent.iterdir()), {self.target, self.sidecar})

    def test_late_competing_files_survive_without_an_orphaned_partner(self):
        for files in ((self.target,), (self.sidecar,), (self.target, self.sidecar)):
            with self.subTest(files=files):
                def competing_write(path, *args, **kwargs):
                    path.write_bytes(b"new audio")
                    for file in files:
                        file.write_bytes(b"other take")

                self.write_audio.side_effect = competing_write
                with self.assertRaises(FileExistsError):
                    self.publish()
                self.assertEqual(set(self.target.parent.iterdir()), set(files))
                for file in files:
                    self.assertEqual(file.read_bytes(), b"other take")
                    file.unlink()

    def test_failed_write_leaves_neither_file(self):
        self.write_audio.side_effect = OSError("out of space")
        with self.assertRaisesRegex(OSError, "out of space"):
            self.publish()
        self.assertEqual(list(self.target.parent.iterdir()), [])


if __name__ == "__main__":
    unittest.main()
