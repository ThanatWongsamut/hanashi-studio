"""Offline checks for the optional vertical subtitle worker."""

import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import numpy as np
from PIL import ImageFont, features

from workers.media.subtitles import layers, load, read, reading_tile, validate


class SubtitleTests(unittest.TestCase):
    def setUp(self):
        sample = Path(__file__).resolve().parents[2] / "examples/cream-buns/episode.json"
        self.script = read(sample)
        self.script["lines"] = [self.script["lines"][-1]]
        line = self.script["lines"][0]
        self.timing = dict(
            fps=30, frame_count=60, units="frames", end="exclusive",
            japanese=[
                dict(id="a", line=line["id"], display="……二つとも", start=1, end=28),
                dict(id="b", line=line["id"], display="食べちゃった。", start=28, end=55),
            ],
            thai=[dict(line=line["id"], thai=line["thai"], start=1, end=55)],
            words=[
                dict(cue_id="a", text="二つ", characters=[2, 4], start=5, end=13),
                dict(cue_id="a", text="とも", characters=[4, 6], start=16, end=28),
                dict(cue_id="b", text="食べちゃった", characters=[0, 6], start=28, end=50),
            ],
        )

    def test_highlight_pauses_and_translation_holds_across_cues(self):
        jp, th, words = validate(self.script, self.timing)
        self.assertIsNone(jp[0])
        self.assertEqual(words[12]["text"], "二つ")
        self.assertIsNone(words[13])
        self.assertEqual(words[27]["text"], "とも")
        self.assertEqual(words[28]["text"], "食べちゃった")
        self.assertIs(th[27], th[28])
        self.assertIsNone(words[50])
        self.assertIsNone(th[55])

    def test_missing_word(self):
        self.timing["words"].pop(0)
        with self.assertRaises(ValueError):
            validate(self.script, self.timing)

    def test_overlap(self):
        self.timing["words"][1]["start"] = 12
        with self.assertRaises(ValueError):
            validate(self.script, self.timing)

    def test_mismatched_thai(self):
        self.timing["thai"][0]["thai"] = "อีกชิ้น"
        with self.assertRaises(ValueError):
            validate(self.script, self.timing)

    def test_punctuation_stays_neutral(self):
        self.timing["words"][-1].update(text="食べちゃった。", characters=[0, 7])
        with self.assertRaises(ValueError):
            validate(self.script, self.timing)

    def with_guides(self):
        def guide(a, text, kana, latin):
            return dict(characters=[a, a + len(text)], text=text, kana=kana, romaji=latin)

        first, second = self.timing["japanese"]
        first["guides"] = [
            guide(2, "二", "ふた", "futa"), guide(3, "つ", "つ", "tsu"),
            guide(4, "と", "と", "to"), guide(5, "も", "も", "mo"),
        ]
        second["guides"] = [
            guide(0, "食", "た", "ta"), guide(1, "べ", "べ", "be"),
            guide(2, "ちゃ", "ちゃ", "cha"), guide(4, "った", "った", "tta"),
        ]
        self.timing["reading_mode"] = "romaji"
        return first, second

    def test_readings_keep_the_original_word_and_thai_timing(self):
        original = validate(self.script, self.timing)
        self.with_guides()
        for mode in ("romaji", "hiragana", "off"):
            self.timing["reading_mode"] = mode
            actual = validate(self.script, self.timing)
            self.assertEqual(original, actual)
            self.assertEqual(actual[2][29]["text"], "食べちゃった")

    def test_romaji_highlight_follows_spoken_spans_and_clears_on_pauses(self):
        self.with_guides()
        self.timing["highlight_romaji"] = True
        tracks = validate(self.script, self.timing)
        base = "workers.media.subtitles."
        with (patch(base + "lettering", return_value=("text", 100, 400)),
              patch(base + "reading_tile", side_effect=lambda *args: ("guide", args[-1]))):
            follow = list(layers({}, tracks, "romaji", highlight_romaji=True))
            self.assertEqual(follow[12][1], ("guide", (2, 4)))
            self.assertEqual(follow[13][1], ("guide", None))
            self.assertEqual(follow[16][1], ("guide", (4, 6)))
            self.assertEqual(follow[28][1], ("guide", (0, 6)))
            self.assertEqual(follow[50][1], ("guide", None))
            for mode, highlight in [("romaji", False), ("hiragana", True)]:
                steady = list(layers({}, tracks, mode, highlight))
                self.assertEqual(steady[12][1], ("guide", None))
                self.assertEqual(steady[12][::2], follow[12][::2])

    def test_highlight_must_not_split_a_combined_sound(self):
        self.with_guides()
        self.timing["highlight_romaji"] = True
        self.timing["words"][-1:] = [
            dict(cue_id="b", text="食べち", characters=[0, 3], start=28, end=39),
            dict(cue_id="b", text="ゃった", characters=[3, 6], start=39, end=50),
        ]
        with self.assertRaisesRegex(ValueError, "splits a reading"):
            validate(self.script, self.timing)

    def test_highlight_setting_must_be_boolean(self):
        self.timing["highlight_romaji"] = "false"
        with self.assertRaisesRegex(ValueError, "highlight_romaji"):
            validate(self.script, self.timing)

    @unittest.skipUnless(features.check("raqm"), "Rendering requires Pillow with RAQM")
    def test_tint_moves_between_readings_without_changing_their_geometry(self):
        with TemporaryDirectory() as tmp:
            # Only the Latin guides are drawn. Use the font bundled with Pillow.
            font = Path(tmp) / "roman.ttf"
            bundled = getattr(ImageFont.load_default(), "font_bytes", None)
            if bundled is None:
                self.skipTest("This Pillow version lacks a bundled TrueType font")
            font.write_bytes(bundled)
            style = dict(japanese=dict(font=font, size=88, baseline=1170, max_width=770))
            cue = dict(id="c", display="ちゃった", guides=[
                dict(characters=[0, 2], text="ちゃ", kana="ちゃ", romaji="cha"),
                dict(characters=[2, 4], text="った", kana="った", romaji="tta"),
            ])
            plain, x, y = reading_tile(style, cue, "romaji", 100)
            self.assertTrue(np.array_equal(plain[:, :, 1], plain[:, :, 2]))
            for span, left in [((0, 2), True), ((2, 4), False)]:
                active, tx, ty = reading_tile(style, cue, "romaji", 100, span)
                self.assertEqual((tx, ty), (x, y))
                self.assertTrue(np.array_equal(plain[:, :, 3], active[:, :, 3]))
                changed = np.any(active != plain, axis=2)
                self.assertGreater(changed.sum(), 0)
                columns = np.nonzero(changed)[1]
                self.assertTrue(np.all((columns < plain.shape[1] / 2) == left))

    def test_alternate_cut_shares_the_profile_but_keeps_its_own_reading_mode(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            episode = root / "episodes" / self.script["episode_id"]
            cut = episode / "extended"
            profile = root / "assets" / self.script["host_id"] / self.script["identity_version"] / "subtitles"
            profile.mkdir(parents=True)
            # Loading checks the font checksum. Drawing is outside this test.
            font = profile / "test.font"
            font.write_bytes(b"test font")
            row = dict(font=font.name, sha256=hashlib.sha256(font.read_bytes()).hexdigest())
            style = dict(host_id=self.script["host_id"], identity_version=self.script["identity_version"],
                         default_style="V3", frame=[1080, 1920], japanese=row, thai=row)
            (profile / "preference.json").write_text(json.dumps(style), encoding="utf-8")
            for folder in (episode, cut):
                (folder / "captions").mkdir(parents=True)
                (folder / "episode.json").write_text(json.dumps(self.script), encoding="utf-8")
                if folder == cut:
                    self.with_guides()
                    self.timing["highlight_romaji"] = True
                (folder / "captions/timing.json").write_text(json.dumps(self.timing), encoding="utf-8")

            self.assertEqual(load(cut, readings="off")[1]["reading_mode"], "off")
            self.assertEqual(load(cut)[1]["reading_mode"], "romaji")
            self.assertFalse(load(cut, highlight_romaji=False)[1]["highlight_romaji"])
            self.assertTrue(load(cut)[1]["highlight_romaji"])
            self.assertNotIn("reading_mode", load(episode)[1])
            with self.assertRaisesRegex(ValueError, "Missing reading"):
                load(episode, readings="romaji")

    def test_missing_guides_only_allowed_for_plain_captions(self):
        self.assertIsNone(reading_tile({}, self.timing["japanese"][0], "off", 0))
        self.timing["reading_mode"] = "romaji"
        with self.assertRaisesRegex(ValueError, "Missing reading"):
            validate(self.script, self.timing)

    def test_reading_continues_to_match_the_script_across_cues(self):
        for key, value in [("kana", "に"), ("romaji", "ni")]:
            first, _ = self.with_guides()
            first["guides"][0][key] = value
            with self.assertRaisesRegex(ValueError, "Readings differ"):
                validate(self.script, self.timing)

    def test_guides_cannot_overlap_skip_kana_or_cover_punctuation(self):
        for problem in ("overlap", "gap", "punctuation", "wrong character"):
            first, second = self.with_guides()
            if problem == "overlap":
                second["guides"].insert(1, second["guides"][0])
            elif problem == "gap":
                first["guides"].pop(1)
            elif problem == "punctuation":
                first["guides"][0].update(characters=[0, 3], text="……二")
            else:
                first["guides"][0]["text"] = "一"
            with self.assertRaisesRegex(ValueError, "reading guides"):
                validate(self.script, self.timing)


if __name__ == "__main__":
    unittest.main()
