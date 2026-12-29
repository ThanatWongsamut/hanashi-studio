"""Read one studio PNG from stdin and report a verified frame as JSON."""

import json
import struct
import subprocess
import sys

MAX_BYTES = 16 * 1024 * 1024


def inspect(png: bytes) -> dict:
    if (
        len(png) > MAX_BYTES
        or len(png) < 33
        or not png.startswith(b"\x89PNG\r\n\x1a\n")
        or png[12:16] != b"IHDR"
    ):
        raise ValueError("Expected a studio PNG up to 16 MiB.")
    width, height = struct.unpack(">II", png[16:24])
    if not (0 < width <= 4096 and 0 < height <= 4096):
        raise ValueError("Image dimensions exceed the studio limit.")

    source = ["-protocol_whitelist", "pipe", "-f", "png_pipe", "-i", "pipe:0"]
    probe = subprocess.run(
        [
            "ffprobe", "-v", "error", *source,
            "-select_streams", "v:0", "-show_entries", "stream=codec_name,width,height,pix_fmt",
            "-of", "json",
        ],
        input=png, capture_output=True, check=True, timeout=10,
    )
    streams = json.loads(probe.stdout).get("streams", [])
    if len(streams) != 1 or streams[0].get("codec_name") != "png":
        raise ValueError("Could not identify a PNG frame.")
    # Probe metadata alone can succeed even when the image data is corrupt.
    subprocess.run(
        ["ffmpeg", "-v", "error", "-xerror", *source, "-frames:v", "1", "-f", "null", "-"],
        input=png, capture_output=True, check=True, timeout=10,
    )
    return streams[0]


if __name__ == "__main__":
    try:
        print(json.dumps(inspect(sys.stdin.buffer.read(MAX_BYTES + 1))))
    except FileNotFoundError as exc:
        sys.exit(f"Install {exc.filename} to run the media check.")
    except (ValueError, subprocess.SubprocessError) as exc:
        sys.exit(f"Portrait check failed. {exc}")
