import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "./render.js";

export const TILE_SIZE = 32;
export const STAGE_WIDTH_TILES = 120;
export const STAGE_HEIGHT_TILES = 12;
export const STAGE_PIXEL_WIDTH = STAGE_WIDTH_TILES * TILE_SIZE;
export const GROUND_ROW = 9;

const HOLES = [
  { x: 18, width: 2 },
  { x: 46, width: 2 },
  { x: 83, width: 2 },
  { x: 101, width: 2 },
];

const BLOCK_GROUPS = [
  { row: 8, from: 23, to: 24 },
  { row: 7, from: 25, to: 26 },
  { row: 7, from: 49, to: 52 },
  { row: 6, from: 54, to: 57 },
  { row: 7, from: 59, to: 61 },
  { row: 8, from: 86, to: 87 },
  { row: 8, from: 112, to: 117 },
  { row: 7, from: 114, to: 117 },
];

function buildStageMap() {
  const rows = Array.from({ length: STAGE_HEIGHT_TILES }, () =>
    Array(STAGE_WIDTH_TILES).fill("."),
  );

  for (let col = 0; col < STAGE_WIDTH_TILES; col += 1) {
    rows[GROUND_ROW][col] = "G";
    for (let row = GROUND_ROW + 1; row < STAGE_HEIGHT_TILES; row += 1) {
      rows[row][col] = "D";
    }
  }

  for (const hole of HOLES) {
    for (let col = hole.x; col < hole.x + hole.width; col += 1) {
      for (let row = GROUND_ROW; row < STAGE_HEIGHT_TILES; row += 1) {
        rows[row][col] = ".";
      }
    }
  }

  for (const group of BLOCK_GROUPS) {
    for (let col = group.from; col <= group.to; col += 1) {
      rows[group.row][col] = "B";
    }
  }

  return rows.map((row) => row.join(""));
}

export const STAGE_MAP = buildStageMap();

export const STAGE_DATA = Object.freeze({
  spawn: { x: 2 * TILE_SIZE, y: GROUND_ROW * TILE_SIZE - 44 },
  goal: { x: 115 * TILE_SIZE, y: 6 * TILE_SIZE },
  enemies: [
    { type: "shibata", x: 29 * TILE_SIZE, minX: 27 * TILE_SIZE, maxX: 35 * TILE_SIZE },
    { type: "shibata", x: 40 * TILE_SIZE, minX: 37 * TILE_SIZE, maxX: 45 * TILE_SIZE },
    { type: "kabigon", x: 68 * TILE_SIZE, minX: 68 * TILE_SIZE, maxX: 68 * TILE_SIZE, sleeping: true },
    { type: "kabigon", x: 76 * TILE_SIZE, minX: 73 * TILE_SIZE, maxX: 81 * TILE_SIZE },
    { type: "shibata", x: 89 * TILE_SIZE, minX: 86 * TILE_SIZE, maxX: 96 * TILE_SIZE },
    { type: "shibata", x: 106 * TILE_SIZE, minX: 104 * TILE_SIZE, maxX: 111 * TILE_SIZE },
  ],
});

export function tileAt(col, row) {
  if (col < 0 || col >= STAGE_WIDTH_TILES || row < 0 || row >= STAGE_HEIGHT_TILES) {
    return ".";
  }
  return STAGE_MAP[row][col];
}

export function isSolidTile(col, row) {
  const tile = tileAt(col, row);
  return tile === "G" || tile === "D" || tile === "B";
}

export function isSolidAtPixel(x, y) {
  return isSolidTile(Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE));
}

export function surfaceYAt(x) {
  const col = Math.max(0, Math.min(STAGE_WIDTH_TILES - 1, Math.floor(x / TILE_SIZE)));
  for (let row = 0; row < STAGE_HEIGHT_TILES; row += 1) {
    if (isSolidTile(col, row)) {
      return row * TILE_SIZE;
    }
  }
  return LOGICAL_HEIGHT + TILE_SIZE;
}

export function clampCamera(x) {
  return Math.max(0, Math.min(STAGE_PIXEL_WIDTH - LOGICAL_WIDTH, Math.round(x)));
}

export function drawStageBackground(context, sprites, cameraX, time) {
  const sky = context.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  sky.addColorStop(0, "#24184f");
  sky.addColorStop(0.58, "#6a3562");
  sky.addColorStop(1, "#e87856");
  context.fillStyle = sky;
  context.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  context.fillStyle = "#ffd95a";
  context.fillRect(518, 58, 34, 34);
  context.fillStyle = "#fff2a3";
  context.fillRect(524, 64, 22, 22);

  const farOffset = -Math.round((cameraX * 0.12) % 192);
  for (let x = farOffset - 192; x < LOGICAL_WIDTH + 192; x += 192) {
    sprites.draw(context, "mountainFar", x, 152, Math.floor(x / 192) & 1);
  }

  const nearOffset = -Math.round((cameraX * 0.28) % 256);
  for (let x = nearOffset - 256; x < LOGICAL_WIDTH + 256; x += 256) {
    sprites.draw(context, "mountainNear", x, 184, 0);
  }

  const cloudShift = Math.round((time * 6 - cameraX * 0.08) % 760);
  sprites.draw(context, "cloud", cloudShift - 120, 62, 0);
  sprites.draw(context, "cloud", cloudShift + 330, 104, 1);
}

export function drawStageTiles(context, sprites, cameraX) {
  const firstCol = Math.max(0, Math.floor(cameraX / TILE_SIZE) - 1);
  const lastCol = Math.min(
    STAGE_WIDTH_TILES - 1,
    Math.ceil((cameraX + LOGICAL_WIDTH) / TILE_SIZE) + 1,
  );

  for (let row = 0; row < STAGE_HEIGHT_TILES; row += 1) {
    for (let col = firstCol; col <= lastCol; col += 1) {
      const tile = tileAt(col, row);
      if (tile === ".") {
        continue;
      }
      const x = col * TILE_SIZE - cameraX;
      const y = row * TILE_SIZE;
      const spriteName = tile === "G" ? "groundTop" : tile === "D" ? "dirt" : "block";
      sprites.draw(context, spriteName, x, y, (row + col) & 1);
    }
  }
}
