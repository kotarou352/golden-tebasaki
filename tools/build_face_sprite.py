"""Build the tiny, runtime-only face grid used by the player sprites.

The source portrait is intentionally ignored by git.  This script keeps only a
small, quantized grid in ``src/sprites_face.js``; the game never loads the photo.
"""

from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path

from PIL import Image


PROJECT_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SOURCE = PROJECT_ROOT / "my" / "HPqzaqgaAAACKtQ.jpg"
DEFAULT_OUTPUT = PROJECT_ROOT / "src" / "sprites_face.js"
FACE_CROP = (140, 180, 690, 900)
TARGET_WIDTH = 30
TARGET_HEIGHT = 39
MAX_PHOTO_COLORS = 31
# 背景（明るい窓）との色距離。82 だと左こめかみの明るい肌まで透過され「ツノ」状の穴が出た。45 以下は背景が漏れる
BACKGROUND_TOLERANCE = 60
OUTLINE_KEY = "#"
OUTLINE_COLOR = "#21191b"
PALETTE_KEYS = "0123456789abcdefghijklmnopqrstu"


def color_distance(left: tuple[int, int, int], right: tuple[int, int, int]) -> float:
    return sum((a - b) ** 2 for a, b in zip(left, right)) ** 0.5


def within_head_silhouette(x: int, y: int) -> bool:
    """A superellipse trims photo corners while retaining hair, ears, and chin."""

    nx = abs((x + 0.5 - TARGET_WIDTH / 2) / (TARGET_WIDTH * 0.49))
    ny = abs((y + 0.5 - TARGET_HEIGHT / 2) / (TARGET_HEIGHT * 0.51))
    return nx**3.2 + ny**3.2 <= 1


def background_mask(image: Image.Image) -> list[list[bool]]:
    pixels = image.load()
    corners = [
        pixels[0, 0],
        pixels[TARGET_WIDTH - 1, 0],
        pixels[0, TARGET_HEIGHT - 1],
        pixels[TARGET_WIDTH - 1, TARGET_HEIGHT - 1],
    ]
    mask = [[not within_head_silhouette(x, y) for x in range(TARGET_WIDTH)] for y in range(TARGET_HEIGHT)]
    queue: deque[tuple[int, int]] = deque(
        (x, y)
        for y in range(TARGET_HEIGHT)
        for x in range(TARGET_WIDTH)
        if mask[y][x]
    )

    def resembles_background(x: int, y: int) -> bool:
        return min(color_distance(pixels[x, y], corner) for corner in corners) <= BACKGROUND_TOLERANCE

    for x in range(TARGET_WIDTH):
        for y in (0, TARGET_HEIGHT - 1):
            if not mask[y][x] and resembles_background(x, y):
                mask[y][x] = True
                queue.append((x, y))
    for y in range(TARGET_HEIGHT):
        for x in (0, TARGET_WIDTH - 1):
            if not mask[y][x] and resembles_background(x, y):
                mask[y][x] = True
                queue.append((x, y))

    while queue:
        x, y = queue.popleft()
        for next_x, next_y in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if not (0 <= next_x < TARGET_WIDTH and 0 <= next_y < TARGET_HEIGHT):
                continue
            if mask[next_y][next_x]:
                continue
            if not within_head_silhouette(next_x, next_y) or resembles_background(next_x, next_y):
                mask[next_y][next_x] = True
                queue.append((next_x, next_y))

    return mask


def neighbors8(x: int, y: int) -> list[tuple[int, int]]:
    return [
        (next_x, next_y)
        for next_y in range(max(0, y - 1), min(TARGET_HEIGHT, y + 2))
        for next_x in range(max(0, x - 1), min(TARGET_WIDTH, x + 2))
        if (next_x, next_y) != (x, y)
    ]


def close_hair_gaps(mask: list[list[bool]], image: Image.Image) -> None:
    """Fill 1px background leaks between hair strands and the head.

    A transparent cell surrounded mostly by opaque cells is re-opened, and its
    photo color is replaced by the mean of the opaque neighbours so the window
    glare that caused the leak does not end up in the palette.
    """

    pixels = image.load()
    for _ in range(2):
        filled: list[tuple[int, int]] = []
        for y in range(TARGET_HEIGHT):
            for x in range(TARGET_WIDTH):
                if not mask[y][x] or not within_head_silhouette(x, y):
                    continue
                opaque = [(nx, ny) for nx, ny in neighbors8(x, y) if not mask[ny][nx]]
                if len(opaque) >= 5:
                    filled.append((x, y))
                    mean = tuple(
                        sum(pixels[nx, ny][channel] for nx, ny in opaque) // len(opaque)
                        for channel in range(3)
                    )
                    pixels[x, y] = mean
        for x, y in filled:
            mask[y][x] = False
        if not filled:
            break


def keep_largest_component(mask: list[list[bool]]) -> None:
    """Drop opaque islands (stray hair tufts) that are detached from the head."""

    seen = [[False] * TARGET_WIDTH for _ in range(TARGET_HEIGHT)]
    components: list[list[tuple[int, int]]] = []
    for y in range(TARGET_HEIGHT):
        for x in range(TARGET_WIDTH):
            if mask[y][x] or seen[y][x]:
                continue
            component = []
            queue = deque([(x, y)])
            seen[y][x] = True
            while queue:
                cx, cy = queue.popleft()
                component.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < TARGET_WIDTH and 0 <= ny < TARGET_HEIGHT and not mask[ny][nx] and not seen[ny][nx]:
                        seen[ny][nx] = True
                        queue.append((nx, ny))
            components.append(component)
    if not components:
        raise RuntimeError("Face grid is fully transparent; check FACE_CROP")
    largest = max(components, key=len)
    for component in components:
        if component is not largest:
            for x, y in component:
                mask[y][x] = True


def build_grid(source: Path) -> tuple[dict[str, str | None], list[str]]:
    with Image.open(source) as original:
        image = original.convert("RGB").crop(FACE_CROP)
    image = image.resize((TARGET_WIDTH, TARGET_HEIGHT), Image.Resampling.BOX)
    transparent = background_mask(image)
    close_hair_gaps(transparent, image)
    keep_largest_component(transparent)

    quantize_input = image.copy()
    quantize_pixels = quantize_input.load()
    for y in range(TARGET_HEIGHT):
        for x in range(TARGET_WIDTH):
            if transparent[y][x]:
                quantize_pixels[x, y] = (255, 0, 255)

    quantized = quantize_input.quantize(
        colors=MAX_PHOTO_COLORS,
        method=Image.Quantize.MEDIANCUT,
        dither=Image.Dither.NONE,
    ).convert("RGB")
    quantized_pixels = quantized.load()

    used_colors = sorted(
        {
            quantized_pixels[x, y]
            for y in range(TARGET_HEIGHT)
            for x in range(TARGET_WIDTH)
            if not transparent[y][x]
        },
        key=lambda rgb: (sum(rgb), rgb),
    )
    if len(used_colors) > len(PALETTE_KEYS):
        raise RuntimeError(f"Face grid needs {len(used_colors)} keys; only {len(PALETTE_KEYS)} are available")

    color_keys = {color: PALETTE_KEYS[index] for index, color in enumerate(used_colors)}
    cells = [
        ["." if transparent[y][x] else color_keys[quantized_pixels[x, y]] for x in range(TARGET_WIDTH)]
        for y in range(TARGET_HEIGHT)
    ]

    opaque = [[cell != "." for cell in row] for row in cells]
    for y in range(TARGET_HEIGHT):
        for x in range(TARGET_WIDTH):
            if opaque[y][x]:
                continue
            neighbors = (
                (next_x, next_y)
                for next_y in range(max(0, y - 1), min(TARGET_HEIGHT, y + 2))
                for next_x in range(max(0, x - 1), min(TARGET_WIDTH, x + 2))
                if (next_x, next_y) != (x, y)
            )
            if any(opaque[next_y][next_x] for next_x, next_y in neighbors):
                cells[y][x] = OUTLINE_KEY

    palette: dict[str, str | None] = {".": None, OUTLINE_KEY: OUTLINE_COLOR}
    palette.update({key: "#%02x%02x%02x" % color for color, key in color_keys.items()})
    return palette, ["".join(row) for row in cells]


def render_module(palette: dict[str, str | None], rows: list[str]) -> str:
    palette_lines = [
        f'    {key!r}: {"null" if color is None else repr(color)},' for key, color in palette.items()
    ]
    row_lines = [f"    {row!r}," for row in rows]
    return "\n".join(
        [
            "// Generated by tools/build_face_sprite.py. The source photo is not needed at runtime.",
            "// Do not edit this file by hand; regenerate it with the script above.",
            "export const GENERATED_FACE = Object.freeze({",
            f"  width: {TARGET_WIDTH},",
            f"  height: {TARGET_HEIGHT},",
            "  palette: Object.freeze({",
            *palette_lines,
            "  }),",
            "  rows: Object.freeze([",
            *row_lines,
            "  ]),",
            "});",
            "",
        ]
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE, help="source portrait")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help="generated JS module")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    source = args.source.resolve()
    output = args.output.resolve()
    if not source.is_file():
        raise SystemExit(
            f"Source portrait was not found: {source}\n"
            "Restore the ignored my/ reference folder, then run this command again."
        )

    palette, rows = build_grid(source)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(render_module(palette, rows), encoding="utf-8", newline="\n")
    print(f"Wrote {output} ({TARGET_WIDTH}x{TARGET_HEIGHT}, {len(palette) - 1} visible colors)")


if __name__ == "__main__":
    main()
