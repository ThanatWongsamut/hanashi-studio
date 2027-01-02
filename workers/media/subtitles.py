"""Apply a host's local subtitle preference to one timed vertical video."""

import argparse
from fractions import Fraction
from functools import lru_cache
import hashlib
from itertools import groupby
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unicodedata

import cv2
import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageFont

READING_MODES = ("romaji", "hiragana", "off")
ROMAJI_ACTIVE = "#FF7CA8"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def verify(path, digest):
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
            raise ValueError(f"File has changed since approval: {path.name}")


def inside(folder, name):
    path = (folder / name).resolve()
    if not path.is_relative_to(folder.resolve()):
        raise ValueError("Expected a path inside the local library.")
    return path


def index_frames(rows, count):
    """Non-overlapping intervals. Empty time belongs to no cue or spoken word."""
    active = [None] * count
    previous = 0
    for row in rows:
        start, end = row["start"], row["end"]
        if (type(start) is not int or type(end) is not int
                or not previous <= start < end <= count):
            raise ValueError("Check cue order, overlaps and frame boundaries.")
        active[start:end] = [row] * (end - start)
        previous = end
    return active


def silent(char):
    return char.isspace() or unicodedata.category(char).startswith("P")


def hiragana(reading):
    """Fold kana width and script without touching the display text or its offsets."""
    # The ordinary katakana and hiragana blocks have the same order, 0x60 apart.
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c
                   for c in unicodedata.normalize("NFKC", reading))


def check_guides(cues, line):
    """Verify the supplied pronunciation in context, including particles and counters."""
    kana, latin = [], []
    for cue in cues:
        text = cue["display"]
        pos = 0
        for guide in cue.get("guides", []):
            a, b = guide["characters"]
            reading = hiragana(guide["kana"])
            if (type(a) is not int or type(b) is not int or not pos <= a < b <= len(text)
                    or text[a:b] != guide["text"] or any(map(silent, text[a:b]))
                    or not all(map(silent, text[pos:a]))
                    or not re.fullmatch(r"[ぁ-ゖー]+", reading)
                    or not re.fullmatch(r"[a-zA-ZāīūēōĀĪŪĒŌ]+", guide["romaji"])):
                raise ValueError(f"Check reading guides in {cue['id']}.")
            kana.append(reading)
            latin.append(guide["romaji"])
            pos = b
        if not all(map(silent, text[pos:])):
            raise ValueError(f"Missing reading guides in {cue['id']}.")

    def letters(text):
        return "".join(c for c in text if c.isalpha()).casefold()

    if (letters("".join(kana)) != letters(hiragana(line["reading"]))
            or letters("".join(latin)) != letters(line["romaji"])):
        raise ValueError(f"Readings differ from the saved script at {line['id']}.")


def validate(script, timing):
    count = timing["frame_count"]
    if (type(count) is not int or not 0 < count <= 1_000_000
            or type(timing["fps"]) is not int or not 0 < timing["fps"] <= 120
            or timing["units"] != "frames" or timing["end"] != "exclusive"):
        raise ValueError("Use frame intervals with exclusive ends and an integer frame rate.")
    if timing.get("episode_id", script["episode_id"]) != script["episode_id"]:
        raise ValueError("The timing belongs to another episode.")
    mode = timing.get("reading_mode", "off")
    if mode not in READING_MODES:
        raise ValueError("Choose romaji, hiragana or off for reading_mode.")
    highlight = timing.get("highlight_romaji", False)
    if not isinstance(highlight, bool):
        raise ValueError("Use true or false for highlight_romaji.")
    lines = {line["id"]: line for line in script["lines"]}
    if not lines or len(lines) != len(script["lines"]):
        raise ValueError("A script needs distinct line IDs.")
    for track, field in (("japanese", "display"), ("thai", "thai")):
        groups = groupby(timing[track], key=lambda cue: cue["line"])
        seen = []
        for key, cues in groups:
            seen.append(key)
            cues = list(cues)
            phrases = [cue[field] for cue in cues]
            if any(not s.strip() or len(s.splitlines()) != 1 or len(s) > 200 for s in phrases):
                raise ValueError(f"Split the {track} cue into readable single lines.")
            if key not in lines or "".join("".join(phrases).split()) != "".join(lines[key][field].split()):
                raise ValueError(f"The {track} text differs from the script at {key}.")
            if track == "japanese" and (mode != "off" or any("guides" in c for c in cues)):
                check_guides(cues, lines[key])
        if seen != list(lines):
            raise ValueError(f"Check {track} line IDs against the script.")

    jp = index_frames(timing["japanese"], count)
    th = index_frames(timing["thai"], count)
    spoken = index_frames(timing["words"], count)
    if any(b and (not a or a["line"] != b["line"]) for a, b in zip(jp, th)):
        raise ValueError("Thai translations must stay with their Japanese line.")

    cursor = {}
    for word in timing["words"]:
        cue = jp[word["start"]]
        if (not cue or cue is not jp[word["end"] - 1] or word["cue_id"] != cue["id"]
                or word.get("line", cue["line"]) != cue["line"]):
            raise ValueError("A spoken word lies outside its Japanese cue.")
        text = cue["display"]
        a, b = word["characters"]
        start = cursor.get(cue["id"], 0)
        if (type(a) is not int or type(b) is not int or not start <= a < b <= len(text)
                or text[a:b] != word["text"] or any(map(silent, text[a:b]))
                or not all(map(silent, text[start:a]))):
            raise ValueError(f"Check the highlighted characters in {cue['id']}.")
        if highlight and any(lo < a < hi or lo < b < hi
                             for lo, hi in (g["characters"] for g in cue.get("guides", []))):
            raise ValueError(f"A word boundary splits a reading in {cue['id']}.")
        cursor[cue["id"]] = b
    if len(cursor) != len(timing["japanese"]) or any(
        not all(map(silent, c["display"][cursor[c["id"]]:])) for c in timing["japanese"]
    ):
        raise ValueError("Every spoken word needs timing in its own cue.")
    return jp, th, spoken


def load(episode, timing_path=None, readings=None, highlight_romaji=None):
    script = read(episode / "episode.json")
    host, version = script["host_id"], script["identity_version"]
    if not all(re.fullmatch(r"[A-Za-z0-9_-]+", key) for key in (host, version)):
        raise ValueError("Invalid host or identity version.")
    library = episode.parent.parent
    # Alternate cuts can keep their own script and audio under the original episode.
    if library.name == "episodes" and episode.parent.name == script["episode_id"]:
        library = library.parent
    folder = inside(library / "assets", Path(host) / version / "subtitles")
    profile = folder / "preference.json"
    style = read(profile)
    if (style["host_id"], style["identity_version"]) != (host, version):
        raise ValueError("The subtitle profile belongs to a different host.")
    studio = episode / "studio.json"
    if studio.exists() and read(studio)["name"].strip().casefold() != style["name"].casefold():
        raise ValueError("The episode name does not match the host profile.")
    if style["default_style"] != "V3" or style["frame"] != [1080, 1920]:
        raise ValueError("This worker supports the V3 vertical profile.")
    selected = episode / "captions/default.json"
    if timing_path is None and selected.exists():
        choice = read(selected)
        if (choice["episode_id"], choice["style"]) != (script["episode_id"], style["default_style"]):
            raise ValueError("The saved selection belongs to a different episode or style.")
        verify(profile, choice["style_sha256"])
        timing_path = inside(episode, choice["timing"])
        verify(timing_path, choice["timing_sha256"])
        verify(inside(episode, choice["video"]), choice["video_sha256"])
    timing = read(timing_path or episode / "captions/timing.json")
    if readings is not None:
        timing["reading_mode"] = readings
    if highlight_romaji is not None:
        timing["highlight_romaji"] = highlight_romaji
    if timing.get("voice"):
        verify(episode / "audio/voice.wav", timing["voice"])
    for key in ("japanese", "thai"):
        row = style[key]
        row["font"] = folder / row["font"]
        verify(row["font"], row["sha256"])
    return style, timing, validate(script, timing)


def dilate(mask, radius):
    width = 2 * radius + 1
    return cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (width, width)))


def shadow(mask, blur, down=0):
    soft = cv2.GaussianBlur(mask, (0, 0), blur)
    return np.roll(soft, down, axis=0) if down else soft


def color(value):
    return np.asarray(ImageColor.getrgb(value)[::-1], dtype=np.float32)


def typeset(style, language, text, scale):
    row = style[language]
    japanese = language == "japanese"
    locale = "ja" if japanese else "th"
    for size in range(row["size"], 45 if japanese else 33, -1):
        font = ImageFont.truetype(str(row["font"]), size * scale, layout_engine=ImageFont.Layout.RAQM)
        if not japanese:
            font.set_variation_by_axes([row["weight"], 100])
        left, top, right, bottom = font.getbbox(text, anchor="ls", language=locale)
        if right - left <= row["max_width"] * scale:
            break
    else:
        raise ValueError(f"Split the {language} phrase before rendering. It is too wide.")

    pad = 36 * scale
    width = (right - left + pad * 2 + scale - 1) // scale
    height = (bottom - top + pad * 2 + scale - 1) // scale
    ox, oy = pad - left, pad - top
    return font, size, width, height, ox, oy


def lettering(style, language, text, active):
    """Shape the full line once per state. Color never affects the text bounds."""
    row = style[language]
    japanese = language == "japanese"
    locale = "ja" if japanese else "th"
    scale = 4
    font, size, width, height, ox, oy = typeset(style, language, text, scale)
    mask = Image.new("L", (width * scale, height * scale))
    ImageDraw.Draw(mask).text(
        (ox, oy), text, font=font, anchor="ls", language=locale, fill=255,
        stroke_width=round(scale * (0.8 if japanese else 0.08)),
    )

    def reduce_mask(pixels):
        data = cv2.resize(pixels, (width, height), interpolation=cv2.INTER_AREA)
        return data.astype(np.float32) / 255

    full = np.asarray(mask)
    ink = reduce_mask(full)
    # Center the visible ink, excluding full-width punctuation side bearings.
    x, _, w, _ = cv2.boundingRect(np.uint8(ink >= 0.5))
    x = round(style["center_x"] - x - w / 2)
    y = row["baseline"] - round(oy / scale)
    if w == 0 or x < 0 or y < 0 or x + width > 1080 or y + height > 1920:
        raise ValueError("Subtitle does not fit the vertical frame.")
    if japanese:
        edge = reduce_mask(dilate(full, round(scale * size * row["outline_ratio"])))
        alpha = edge + shadow(dilate(edge, 2), 4.2, 4) * 0.55 * (1 - edge)
        fill = np.tile(color(row["ink"]), (width, 1))
        if active:
            a, b = [round((ox + font.getlength(text[:i], language="ja")) / scale) for i in active]
            fill[a:b] = color(row["active"])
        rgb = (ink[..., None] * fill + (edge - ink)[..., None] * color(row["outline"])
               + (alpha - edge)[..., None] * 10)
    else:
        edge = reduce_mask(dilate(full, round(scale * 0.9)))
        halo = shadow(dilate(ink, 5), 6.2) * 0.65
        near = shadow(dilate(ink, 2), 2.1, 2) * 0.90
        shade = 1 - (1 - near) * (1 - halo) * (1 - edge * 0.58)
        alpha = ink + shade * (1 - ink)
        rgb = ink[..., None] * color(row["ink"]) + (alpha - ink)[..., None] * 9
    rgb /= np.maximum(alpha[..., None], 0.0001)
    tile = np.dstack((rgb, alpha * 255)).clip(0, 255).round().astype(np.uint8)
    return tile, x, y


def reading_tile(style, cue, mode, origin_x, active=None):
    """Align labels to the same shaped advances and ink origin used for the Japanese."""
    if mode == "off":
        return None
    if mode not in READING_MODES or not cue.get("guides"):
        raise ValueError(f"Check the reading mode and guides in {cue['id']}.")
    row = style["japanese"]
    text = cue["display"]
    scale = 4
    font, size, width, _, ox, _ = typeset(style, "japanese", text, scale)
    labels = []
    for guide in cue["guides"]:
        label = guide["romaji"] if mode == "romaji" else hiragana(guide["kana"])
        if mode == "hiragana" and guide["text"] == label:
            continue
        a, b = guide["characters"]
        middle = ox + sum(font.getlength(text[:i], language="ja") for i in (a, b)) / 2
        lit = mode == "romaji" and active is not None and active[0] <= a and b <= active[1]
        labels.append((round(middle), label, lit))
    if not labels:
        return None

    # A wide reading like "hito" may share free space with a shorter neighbor.
    # Keep the point size consistent across the cue and never move the base text.
    for points in range(38, 26, -1):
        face = ImageFont.truetype(str(row["font"]), points * scale,
                                  layout_engine=ImageFont.Layout.RAQM)
        end = 0
        for x, label, _ in labels:
            left, _, right, _ = face.getbbox(label, anchor="ms", language="ja")
            if x + left < end + 6 * scale or x + right > (width - 6) * scale:
                break
            end = x + right
        else:
            break
    else:
        raise ValueError(f"Split the reading groups in {cue['id']} to avoid a collision.")

    height, baseline = 78, 53
    y = row["baseline"] - size - 14 - baseline
    if y < 0:
        raise ValueError("Move the Japanese baseline down to fit the reading guide.")
    mask = Image.new("L", (width * scale, height * scale))
    pen = ImageDraw.Draw(mask)
    selected = Image.new("L", mask.size) if any(lit for _, _, lit in labels) else None
    for x, label, lit in labels:
        pen.text((x, baseline * scale), label, font=face, anchor="ms", language="ja", fill=255)
        if lit:
            ImageDraw.Draw(selected).text((x, baseline * scale), label, font=face,
                                          anchor="ms", language="ja", fill=255)
    ink = cv2.resize(np.asarray(mask), (width, height), interpolation=cv2.INTER_AREA)
    ink = ink.astype(np.float32) / 255
    near = shadow(dilate(ink, 2), 1.35, 1) * 0.95
    halo = shadow(dilate(ink, 4), 4.0) * 0.75
    alpha = 1 - (1 - ink) * (1 - near) * (1 - halo)
    light = 9 + 246 * ink / np.maximum(alpha, 0.0001)
    # Only tint the existing ink. The shadow, text positions and opacity stay fixed.
    rgb = np.stack((light, light, light), axis=-1)
    if selected is not None:
        active_ink = cv2.resize(np.asarray(selected), (width, height), interpolation=cv2.INTER_AREA)
        coverage = active_ink.astype(np.float32) / 255 / np.maximum(alpha, 0.0001)
        rgb -= coverage[..., None] * (255 - color(ROMAJI_ACTIVE))
    tile = np.dstack((rgb, alpha * 255)).clip(0, 255).round().astype(np.uint8)
    return tile, origin_x, y


def layers(style, tracks, readings="off", highlight_romaji=False):
    @lru_cache(maxsize=96)
    def line(language, text, span=None):
        return lettering(style, language, text, span)

    previous, previous_span, guide = None, None, None
    for jp, th, word in zip(*tracks, strict=True):
        rows = []
        if jp:
            span = tuple(word["characters"]) if word else None
            rows.append(line("japanese", jp["display"], span))
            active = span if readings == "romaji" and highlight_romaji else None
            if jp is not previous or active != previous_span:
                previous, previous_span = jp, active
                guide = reading_tile(style, jp, readings, rows[0][1], active)
            if guide is not None:
                rows.append(guide)
        if th:
            rows.append(line("thai", th["thai"]))
        yield rows


def draw(frame, rows):
    for tile, x, y in rows:
        height, width = tile.shape[:2]
        area = frame[y:y + height, x:x + width]
        opacity = tile[:, :, 3:4].astype(np.float32) / 255
        area[:] = (tile[:, :, :3] * opacity + area * (1 - opacity) + 0.5).astype(np.uint8)


def probe(path, timing):
    streams = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-protocol_whitelist", "file", "-show_streams",
        "-of", "json", str(path.resolve()),
    ]))["streams"]
    video = next((s for s in streams if s["codec_type"] == "video"), {})
    audio = next((s for s in streams if s["codec_type"] == "audio"), {})
    # FFprobe's display matrix is counterclockwise. Legacy rotate tags are clockwise.
    matrix = next((item["rotation"] for item in video.get("side_data_list", [])
                   if "rotation" in item), None)
    angle = float(matrix) if matrix is not None else -float(video.get("tags", {}).get("rotate", 0))
    if angle % 90:
        raise ValueError("Use a video rotation in multiples of 90 degrees.")
    rotation = int(angle) % 360
    width, height = video.get("width"), video.get("height")
    if rotation in (90, 270):
        width, height = height, width
    if (width, height) != (1080, 1920):
        raise ValueError("The video must display at 1080 × 1920 after rotation.")
    fps = timing["fps"]
    if (video.get("color_space") != "bt709" or audio.get("codec_name") != "aac"
            or Fraction(video["avg_frame_rate"]) != fps or Fraction(video["r_frame_rate"]) != fps
            or int(video["nb_frames"]) != timing["frame_count"]
            or any(abs(float(s["start_time"])) > 1 / fps or
                   abs(float(s["duration"]) * fps - timing["frame_count"]) > 1
                   for s in (video, audio))):
        raise ValueError("Use a matching 1080 × 1920 constant-rate BT.709 clip with AAC audio.")
    return rotation


def encode(source, output, timing, captions):
    if output.suffix.lower() != ".mp4" or output.exists():
        raise ValueError("Choose a new .mp4 path to preserve prior exports.")
    source = source.resolve()
    rotation = probe(source, timing)
    # Raw frames have no dimensions. Apply exactly the transform checked above.
    orient = {0: "null", 90: "transpose=cclock", 180: "hflip,vflip", 270: "transpose=clock"}
    ffmpeg = ["ffmpeg", "-v", "error", "-nostdin", "-xerror", "-filter_threads", "2"]
    local = ["-protocol_whitelist", "file", "-i", str(source)]
    raw = ["-f", "rawvideo", "-pix_fmt", "bgr24"]
    decode = ffmpeg + ["-noautorotate", *local, "-map", "0:v:0",
                       "-vf", f"{orient[rotation]},scale=in_color_matrix=bt709", *raw, "-"]
    with tempfile.TemporaryDirectory(dir=output.parent) as directory:
        temp = Path(directory) / "render.mp4"
        write = ffmpeg + [
            *raw, "-s", "1080x1920", "-framerate", str(timing["fps"]), "-i", "pipe:0",
            *local, "-map", "0:v:0", "-map", "1:a:0", "-map_metadata", "-1",
            "-vf", "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1",
            "-color_range", "tv", "-colorspace", "bt709", "-color_trc", "bt709",
            "-color_primaries", "bt709", "-c:v", "libx264", "-preset", "slow", "-crf", "17",
            "-maxrate", "14M", "-bufsize", "28M", "-g", str(2 * timing["fps"]),
            "-x264-params", "aq-mode=3", "-c:a", "copy", "-movflags", "+faststart", str(temp),
        ]
        with (subprocess.Popen(decode, stdout=subprocess.PIPE) as reader,
              subprocess.Popen(write, stdin=subprocess.PIPE) as writer):
            try:
                for rows in captions:
                    data = reader.stdout.read(1920 * 1080 * 3)
                    frame = np.frombuffer(data, np.uint8).reshape(1920, 1080, 3).copy()
                    draw(frame, rows)
                    writer.stdin.write(frame.data)
                writer.stdin.close()
                if reader.stdout.read(1) or reader.wait() or writer.wait():
                    raise ValueError("Unable to render the complete source.")
            finally:
                for process in (reader, writer):
                    if process.poll() is None:
                        process.terminate()
        probe(temp, timing)
        # Publish only a complete, verified file. Never replace an approved video.
        os.link(temp, output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("episode", type=Path, help="Saved episode folder")
    parser.add_argument("--timing", type=Path, help="Use an alternate timing JSON for this run")
    parser.add_argument("--readings", choices=READING_MODES,
                        help="Override the timed pronunciation guides for this export")
    parser.add_argument("--highlight-romaji", action=argparse.BooleanOptionalAction,
                        help="Tint the romaji of the current spoken Japanese group")
    parser.add_argument("--video", type=Path, help="Caption-free vertical MP4 with the final audio")
    parser.add_argument("--output", type=Path, help="New MP4. Omit to check the layout only.")
    args = parser.parse_args()
    if args.output and not args.video:
        parser.error("--output needs a clean --video")
    style, timing, tracks = load(args.episode.resolve(), args.timing, args.readings, args.highlight_romaji)
    readings = timing.get("reading_mode", "off")
    highlight = readings == "romaji" and timing.get("highlight_romaji", False)
    captions = layers(style, tracks, readings, highlight)
    if args.output:
        encode(args.video, args.output, timing, captions)
    else:
        if args.video:
            probe(args.video, timing)
        for _ in captions:
            pass
    print(json.dumps({
        "style": style["default_style"], "frames": timing["frame_count"],
        "phrases": len(timing["japanese"]), "spoken_groups": len(timing["words"]),
        "readings": readings, "highlight_romaji": highlight, "rendered": bool(args.output),
    }))


if __name__ == "__main__":
    os.umask(0o077)
    cv2.setNumThreads(1)
    try:
        main()
    except (KeyError, ValueError, TypeError, OSError, subprocess.SubprocessError) as exc:
        sys.exit(f"Subtitle check failed. {exc}")
