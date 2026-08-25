import { GENERATED_FACE } from "./sprites_face.js";

function art(source) {
  const rows = source
    .trim()
    .split("\n")
    .map((row) => row.trim());
  const width = rows[0]?.length || 0;
  if (!width || rows.some((row) => row.length !== width)) {
    const mismatches = rows
      .map((row, index) => `${index}:${row.length}`)
      .filter((entry, index) => rows[index].length !== width)
      .join(", ");
    throw new Error(`Invalid pixel-art grid: expected ${width} columns; got ${mismatches}`);
  }
  return rows;
}

function scaleGrid(rows, factor) {
  const expanded = [];
  for (const row of rows) {
    const scaledRow = [...row].map((cell) => cell.repeat(factor)).join("");
    for (let index = 0; index < factor; index += 1) {
      expanded.push(scaledRow);
    }
  }
  return expanded;
}

function patchRows(rows, patches) {
  const next = [...rows];
  for (const [indexText, row] of Object.entries(patches)) {
    const index = Number(indexText);
    if (row.length !== rows[0].length) {
      throw new Error(`Invalid patched row ${index}: expected ${rows[0].length} columns`);
    }
    next[index] = row;
  }
  return next;
}

function createGrid(width, height) {
  return Array.from({ length: height }, () => Array(width).fill("."));
}

function setPixel(grid, x, y, color) {
  if (y >= 0 && y < grid.length && x >= 0 && x < grid[0].length) {
    grid[y][x] = color;
  }
}

function fillRect(grid, x, y, width, height, color) {
  for (let row = y; row < y + height; row += 1) {
    for (let col = x; col < x + width; col += 1) {
      setPixel(grid, col, row, color);
    }
  }
}

function fillEllipse(grid, centerX, centerY, radiusX, radiusY, color) {
  for (let y = Math.floor(centerY - radiusY); y <= Math.ceil(centerY + radiusY); y += 1) {
    for (let x = Math.floor(centerX - radiusX); x <= Math.ceil(centerX + radiusX); x += 1) {
      const normalizedX = (x - centerX) / Math.max(1, radiusX);
      const normalizedY = (y - centerY) / Math.max(1, radiusY);
      if (normalizedX ** 2 + normalizedY ** 2 <= 1) {
        setPixel(grid, x, y, color);
      }
    }
  }
}

function drawLine(grid, fromX, fromY, toX, toY, color, thickness = 1) {
  const steps = Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY), 1);
  for (let step = 0; step <= steps; step += 1) {
    const x = Math.round(fromX + ((toX - fromX) * step) / steps);
    const y = Math.round(fromY + ((toY - fromY) * step) / steps);
    fillEllipse(grid, x, y, Math.floor(thickness / 2), Math.floor(thickness / 2), color);
  }
}

function blitGrid(grid, rows, offsetX, offsetY) {
  rows.forEach((row, y) => {
    [...row].forEach((color, x) => {
      if (color !== ".") {
        setPixel(grid, offsetX + x, offsetY + y, color);
      }
    });
  });
}

function toRows(grid) {
  return grid.map((row) => row.join(""));
}

function recolorKeys(rows, replacements) {
  return rows.map((row) =>
    [...row].map((color) => replacements[color] ?? color).join(""),
  );
}

function cropGrid(rows, x, y, width, height) {
  return rows.slice(y, y + height).map((row) => row.slice(x, x + width));
}

function resizeGrid(rows, width, height) {
  const sourceWidth = rows[0].length;
  const sourceHeight = rows.length;
  return Array.from({ length: height }, (_, y) => {
    const sourceY = Math.min(sourceHeight - 1, Math.floor((y * sourceHeight) / height));
    return Array.from({ length: width }, (_, x) => {
      const sourceX = Math.min(sourceWidth - 1, Math.floor((x * sourceWidth) / width));
      return rows[sourceY][sourceX];
    }).join("");
  });
}

function mountainGrid(width, height, variant) {
  const rows = [];
  const peaks = variant === 0 ? [7, 23, 39] : [2, 18, 34, 46];
  for (let y = 0; y < height; y += 1) {
    let row = "";
    for (let x = 0; x < width; x += 1) {
      let filled = false;
      let highlight = false;
      for (const peak of peaks) {
        const slope = Math.abs(x - peak);
        const mountainTop = 6 + Math.floor(slope * 0.72);
        if (y >= mountainTop) {
          filled = true;
          if (x <= peak && y < mountainTop + 3) {
            highlight = true;
          }
        }
      }
      row += filled ? (highlight ? "L" : y > height - 5 ? "D" : "M") : ".";
    }
    rows.push(row);
  }
  return rows;
}

const PLAYER_POSES = Object.freeze({
  idle: { leftHand: [9, 51], rightHand: [31, 51], leftFoot: [15, 63], rightFoot: [25, 63] },
  walkA: { leftHand: [8, 47], rightHand: [32, 53], leftFoot: [12, 63], rightFoot: [27, 61] },
  walkB: { leftHand: [10, 52], rightHand: [30, 50], leftFoot: [17, 63], rightFoot: [23, 63] },
  walkC: { leftHand: [8, 53], rightHand: [32, 47], leftFoot: [13, 61], rightFoot: [28, 63] },
  jump: { leftHand: [7, 37], rightHand: [33, 37], leftFoot: [14, 62], rightFoot: [28, 60] },
  doubleJump: { leftHand: [5, 43], rightHand: [35, 39], leftFoot: [13, 60], rightFoot: [29, 62] },
  hurt: { leftHand: [5, 45], rightHand: [35, 45], leftFoot: [12, 62], rightFoot: [29, 62] },
});

function drawPlayerBody(grid, poseName) {
  const pose = PLAYER_POSES[poseName];

  drawLine(grid, 13, 39, pose.leftHand[0], pose.leftHand[1], "K", 6);
  drawLine(grid, 27, 39, pose.rightHand[0], pose.rightHand[1], "K", 6);
  drawLine(grid, 13, 39, pose.leftHand[0], pose.leftHand[1], "S", 4);
  drawLine(grid, 27, 39, pose.rightHand[0], pose.rightHand[1], "S", 4);
  fillEllipse(grid, pose.leftHand[0], pose.leftHand[1], 2, 2, "K");
  fillEllipse(grid, pose.rightHand[0], pose.rightHand[1], 2, 2, "K");
  setPixel(grid, pose.leftHand[0], pose.leftHand[1], "L");
  setPixel(grid, pose.rightHand[0], pose.rightHand[1], "L");

  drawLine(grid, 16, 56, pose.leftFoot[0], pose.leftFoot[1], "K", 6);
  drawLine(grid, 24, 56, pose.rightFoot[0], pose.rightFoot[1], "K", 6);
  drawLine(grid, 16, 56, pose.leftFoot[0], pose.leftFoot[1], "S", 4);
  drawLine(grid, 24, 56, pose.rightFoot[0], pose.rightFoot[1], "S", 4);
  fillEllipse(grid, pose.leftFoot[0], pose.leftFoot[1], 3, 1, "K");
  fillEllipse(grid, pose.rightFoot[0], pose.rightFoot[1], 3, 1, "K");

  fillRect(grid, 16, 33, 9, 8, "K");
  fillRect(grid, 17, 34, 7, 7, "S");
  fillEllipse(grid, 20, 47, 11, 14, "K");
  fillEllipse(grid, 20, 47, 9, 12, "S");
  fillEllipse(grid, 18, 42, 5, 5, "L");
  setPixel(grid, 16, 44, "P");
  setPixel(grid, 24, 44, "P");
  setPixel(grid, 20, 51, "D");

  fillRect(grid, 11, 52, 19, 8, "K");
  fillRect(grid, 12, 53, 17, 6, "B");
  fillRect(grid, 13, 54, 3, 2, "O");
  setPixel(grid, 14, 54, "W");
  fillRect(grid, 23, 56, 3, 2, "O");
  setPixel(grid, 24, 56, "W");
  setPixel(grid, 19, 57, "O");
}

function composePlayerFrame(poseName) {
  const grid = createGrid(40, 64);
  drawPlayerBody(grid, poseName);
  blitGrid(grid, GENERATED_FACE.rows, 5, 0);
  return toRows(grid);
}

function composeGoldenFrame(variant) {
  const grid = createGrid(40, 64);
  const lift = variant === 1 ? -2 : variant === 2 ? 2 : 0;

  fillRect(grid, 17, 33, 7, 8, "K");
  fillRect(grid, 18, 34, 5, 7, "S");
  drawLine(grid, 19, 43, 4, 48 + lift, "K", 7);
  drawLine(grid, 21, 43, 36, 43 - lift, "K", 7);
  drawLine(grid, 19, 43, 5, 48 + lift, "Y", 5);
  drawLine(grid, 21, 43, 35, 43 - lift, "Y", 5);
  fillEllipse(grid, 20, 49, 8, 13, "K");
  fillEllipse(grid, 20, 49, 6, 11, "Y");
  drawLine(grid, 11, 46 + lift, 5, 48 + lift, "G", 2);
  drawLine(grid, 28, 43 - lift, 35, 43 - lift, "G", 2);
  drawLine(grid, 19, 42, 21, 59, "W", 2);
  fillEllipse(grid, 20, 61, 4, 2, "G");
  blitGrid(grid, GENERATED_FACE.rows, 5, 0);
  return toRows(grid);
}

const PLAYER_BASE = composePlayerFrame("idle");
const PLAYER_WALK_A = composePlayerFrame("walkA");
const PLAYER_WALK_B = composePlayerFrame("walkB");
const PLAYER_WALK_C = composePlayerFrame("walkC");
const PLAYER_JUMP = composePlayerFrame("jump");
const PLAYER_DOUBLE_JUMP = composePlayerFrame("doubleJump");
const PLAYER_HURT = composePlayerFrame("hurt");
const GOLDEN_BASE = composeGoldenFrame(0);
const GOLDEN_FRAME_B = composeGoldenFrame(1);
const GOLDEN_FRAME_C = composeGoldenFrame(2);
const TRANSITION_WHITE = recolorKeys(PLAYER_BASE, {
  S: "W",
  L: "W",
  D: "W",
  P: "W",
  B: "W",
  O: "W",
});
const TRANSITION_GOLD = recolorKeys(GOLDEN_BASE, { S: "Y", L: "Y", D: "G", P: "Y", B: "G", O: "Y" });
const FACE_ICON = resizeGrid(cropGrid(GENERATED_FACE.rows, 0, 3, 30, 30), 16, 16);

const KABIGON_BASE = art(`
  ...TT......TT...
  ..TTTTTTTTTTTT..
  .TTTCCCCCCCCTTT.
  TTTCCCCCCCCCCTTT
  TTCCCCCCCCCCCCTT
  TCCCKKCCCCKKCCCT
  TCCCWCCKKCCWCCCT
  TTCCCCCCCCCCCCTT
  TTEECCCCCCCCCEET
  TTEECCCCCCCCCEET
  TTEECCCCCCCCCEET
  TTEECCCCCCCCEETT
  .TTEECCCCCCEETT.
  .TTEEETTTTEEETT.
  ..EEEE....EEEE..
  .EEWWE....EWWEE.
`);

const KABIGON_WALK = patchRows(KABIGON_BASE, {
  13: ".TTEETTTTTEEETT.",
  14: ".EEEE......EEEE.",
  15: "EEWWEE....EEWWEE",
});

const KABIGON_SLEEP = art(`
  ....Z...........
  ......Z.........
  ................
  ...TT......TT...
  ..TTTTTTTTTTTT..
  .TTCCCCCCCCTTT..
  TTCCCCCCCCCCCCTT
  TCCCKKCCCCKKCCCT
  TCCCWCCKKCCWCCCT
  TTCCCCCCCCCCCCTT
  TTEECCCCCCCCCEET
  TTEECCCCCCCCCEET
  .TTEECCCCCCEETT.
  .TTEEETTTTEEETT.
  .EEEE......EEEE.
  EEWWEE....EEWWEE
`);

const SHIBATA_POSES = Object.freeze([
  { leftHand: [5, 25], rightHand: [34, 24], leftFoot: [14, 63], rightFoot: [27, 63] },
  { leftHand: [5, 23], rightHand: [34, 26], leftFoot: [11, 63], rightFoot: [25, 61] },
  { leftHand: [6, 27], rightHand: [34, 22], leftFoot: [15, 61], rightFoot: [30, 63] },
]);

function drawRaisedHand(grid, centerX, centerY, side) {
  const fingers = [
    [4 * side, -2],
    [3 * side, -5],
    [1 * side, -7],
    [-2 * side, -6],
    [-4 * side, -4],
  ];
  for (const [offsetX, offsetY] of fingers) {
    drawLine(grid, centerX, centerY, centerX + offsetX, centerY + offsetY, "K", 3);
    drawLine(grid, centerX, centerY, centerX + offsetX, centerY + offsetY, "S", 1);
  }
  fillEllipse(grid, centerX, centerY, 4, 4, "K");
  fillEllipse(grid, centerX, centerY, 3, 3, "M");
  fillRect(grid, centerX - 1, centerY - 2, 2, 3, "L");
}

function composeShibataFrame(index) {
  const pose = SHIBATA_POSES[index];
  const grid = createGrid(40, 64);

  fillEllipse(grid, 7, 13, 6, 9, "K");
  fillEllipse(grid, 6, 18, 5, 11, "A");
  fillEllipse(grid, 7, 22, 4, 8, "H");
  fillRect(grid, 8, 13, 4, 3, "B");

  drawLine(grid, 13, 40, pose.leftHand[0], pose.leftHand[1], "K", 7);
  drawLine(grid, 27, 40, pose.rightHand[0], pose.rightHand[1], "K", 7);
  drawLine(grid, 13, 40, pose.leftHand[0], pose.leftHand[1], "S", 5);
  drawLine(grid, 27, 40, pose.rightHand[0], pose.rightHand[1], "S", 5);
  drawRaisedHand(grid, pose.leftHand[0], pose.leftHand[1], -1);
  drawRaisedHand(grid, pose.rightHand[0], pose.rightHand[1], 1);

  drawLine(grid, 16, 53, pose.leftFoot[0], pose.leftFoot[1], "K", 7);
  drawLine(grid, 24, 53, pose.rightFoot[0], pose.rightFoot[1], "K", 7);
  drawLine(grid, 16, 53, pose.leftFoot[0], pose.leftFoot[1], "N", 5);
  drawLine(grid, 24, 53, pose.rightFoot[0], pose.rightFoot[1], "N", 5);
  fillEllipse(grid, pose.leftFoot[0], pose.leftFoot[1], 4, 1, "Q");
  fillEllipse(grid, pose.rightFoot[0], pose.rightFoot[1], 4, 1, "Q");

  fillEllipse(grid, 20, 47, 11, 13, "K");
  fillEllipse(grid, 20, 47, 9, 11, "G");
  fillEllipse(grid, 17, 43, 5, 5, "g");
  fillRect(grid, 13, 50, 15, 4, "q");
  fillRect(grid, 16, 48, 8, 2, "D");

  fillEllipse(grid, 9, 20, 3, 5, "K");
  fillEllipse(grid, 31, 20, 3, 5, "K");
  fillEllipse(grid, 9, 20, 2, 4, "M");
  fillEllipse(grid, 31, 20, 2, 4, "M");
  fillEllipse(grid, 20, 19, 13, 17, "K");
  fillEllipse(grid, 20, 20, 11, 14, "S");
  fillEllipse(grid, 17, 16, 8, 10, "L");

  fillEllipse(grid, 20, 7, 12, 8, "A");
  fillRect(grid, 9, 7, 5, 15, "H");
  fillRect(grid, 27, 8, 4, 16, "H");
  fillRect(grid, 12, 4, 6, 4, "h");
  fillRect(grid, 22, 3, 7, 4, "H");
  fillEllipse(grid, 20, 8, 3, 5, "S");
  fillRect(grid, 18, 4, 2, 4, "L");

  drawLine(grid, 11, 13, 17, 12, "B", 2);
  drawLine(grid, 23, 12, 29, 13, "B", 2);
  fillEllipse(grid, 15, 17, 5, 5, "K");
  fillEllipse(grid, 25, 17, 5, 5, "K");
  fillEllipse(grid, 15, 17, 4, 4, "W");
  fillEllipse(grid, 25, 17, 4, 4, "W");
  fillEllipse(grid, 16, 18, 2, 2, "E");
  fillEllipse(grid, 24, 18, 2, 2, "E");
  setPixel(grid, 15, 17, "w");
  setPixel(grid, 23, 17, "w");
  fillRect(grid, 19, 20, 3, 4, "D");
  setPixel(grid, 20, 20, "L");

  fillEllipse(grid, 20, 29, 8, 8, "K");
  fillEllipse(grid, 20, 29, 6, 6, "R");
  fillRect(grid, 15, 24, 11, 3, "W");
  fillRect(grid, 16, 27, 9, 1, "U");
  fillEllipse(grid, 20, 33, 4, 2, "T");
  drawLine(grid, 12, 30, 15, 35, "D", 2);
  drawLine(grid, 28, 30, 25, 35, "D", 2);
  for (const [x, y] of [[14, 31], [16, 35], [19, 37], [22, 36], [25, 34], [27, 31]]) {
    setPixel(grid, x, y, "d");
  }

  return toRows(grid);
}

const SHIBATA_BASE = composeShibataFrame(0);
const SHIBATA_RUN_B = composeShibataFrame(1);
const SHIBATA_RUN_C = composeShibataFrame(2);

const WING_BASE = art(`
  ....W...........
  ...WWW..........
  ....W....YYYY...
  .......YYYYYYY..
  ......YYYYYYYYY.
  .....YYYYWYYYYY.
  ....YYYYYWYYYYYY
  ...YYYYYYYYYYYYY
  ..YYYYYGGYYYYYYY
  ...YYYYGGYYYYYYY
  .....YYYYYYYYYYY
  .......YYYYYYYY.
  .........YYYYY..
  ..........YYY...
  ...........Y....
  ................
`);

const CLOUD_A = art(`
  ........................
  ........................
  .......WWW..............
  ......WWWWW....WWW......
  ..WW.WWWWWWW..WWWWW.....
  .WWWWWWWWWWWWWWWWWWW....
  WWWWWWWWWWWWWWWWWWWWWWWW
  WWWWWWWWWWWWWWWWWWWWWWWW
  .CCCCCCCCCCCCCCCCCCCC...
  ..CCCCCCCCCCCCCCCCCC....
  ........................
  ........................
`);

const CLOUD_B = art(`
  ........................
  ..............WWW.......
  ....WWW......WWWWW......
  ...WWWWW...WWWWWWWW.....
  ..WWWWWWWWWWWWWWWWW.....
  WWWWWWWWWWWWWWWWWWWW....
  WWWWWWWWWWWWWWWWWWWWWW..
  .CCCCCCCCCCCCCCCCCCCCCC.
  ..CCCCCCCCCCCCCCCCCCCC..
  ........................
  ........................
  ........................
`);

const GROUND_A = art(`
  YYYYYYYYYYYYYYYY
  LLYLLLYLLYLLLYLL
  GGGGGGGGGGGGGGGG
  GDDGGDGGGDDGGDGG
  DDDDDDDDDDDDDDDD
  DDBDDDDDBDDDDDBD
  DDDDDDDDDDDDDDDD
  DDDDBDDDDDDBDDDD
  DDDDDDDDDDDDDDDD
  DBDDDDDDBDDDDDDD
  DDDDDDDDDDDDDDDD
  DDDDDBDDDDDDBDDD
  DDDDDDDDDDDDDDDD
  DDBDDDDDDBDDDDDB
  DDDDDDDDDDDDDDDD
  DDDDBDDDDDDDBDDD
`);

const GROUND_B = patchRows(GROUND_A, {
  1: "LYLLYLLLYLLYLLLY",
  3: "GGDGGGDDGGDGGGDD",
  7: "DDBDDDDDDBDDDDDD",
  13: "DDDDBDDDDDBDDDDD",
});

const DIRT_A = art(`
  DDDDDDDDDDDDDDDD
  DDBDDDDDBDDDDDBD
  DDDDDDDDDDDDDDDD
  DDDDBDDDDDDBDDDD
  DDDDDDDDDDDDDDDD
  DBDDDDDDBDDDDDDD
  DDDDDDDDDDDDDDDD
  DDDDDBDDDDDDBDDD
  DDDDDDDDDDDDDDDD
  DDBDDDDDDBDDDDDB
  DDDDDDDDDDDDDDDD
  DDDDBDDDDDDDBDDD
  DDDDDDDDDDDDDDDD
  DBDDDDDDBDDDDDBD
  DDDDDDDDDDDDDDDD
  DDDDDBDDDDDBDDDD
`);

const DIRT_B = patchRows(DIRT_A, {
  1: "DDDDBDDDDDBDDDDD",
  5: "DDDBDDDDDDBDDDDD",
  9: "DDDDDDBDDDDDBDDD",
  13: "DDBDDDDDDBDDDDDD",
});

const BLOCK_A = art(`
  KKKKKKKKKKKKKKKK
  KYYYYYYYYYYYYYYK
  KYLLLLLLLLLLLLYK
  KYLDDDDDDDDDDLYK
  KYLDYYYYYYYYDLYK
  KYLDYYYYYYYYDLYK
  KYLDYYLLLLYYDLYK
  KYLDYYLLLLYYDLYK
  KYLDYYYYYYYYDLYK
  KYLDYYYYYYYYDLYK
  KYLDDDDDDDDDDLYK
  KYLLLLLLLLLLLLYK
  KYYYYYYYYYYYYYYK
  KDDDDDDDDDDDDDDK
  KDDDDDDDDDDDDDDK
  KKKKKKKKKKKKKKKK
`);

const PALETTES = {
  player: {
    ...GENERATED_FACE.palette,
    K: "#17131a",
    S: "#d98668",
    L: "#f1ad86",
    D: "#a65448",
    P: "#be5561",
    B: "#5a3025",
    O: "#ee7e36",
    W: "#fff2d2",
  },
  golden: {
    ...GENERATED_FACE.palette,
    K: "#17131a",
    S: "#d98668",
    L: "#f1ad86",
    D: "#a65448",
    P: "#be5561",
    G: "#8c4a13",
    Y: "#f3b51b",
    W: "#fff7be",
  },
  kabigon: {
    ".": null,
    T: "#176a79",
    C: "#f0dfb9",
    E: "#c5a77f",
    K: "#1b2024",
    W: "#ffffff",
    Z: "#fff3a6",
  },
  shibata: {
    ".": null,
    K: "#1b1515",
    A: "#31201c",
    H: "#5c3427",
    h: "#85503a",
    B: "#40251f",
    S: "#bd7052",
    M: "#d68a67",
    L: "#eda984",
    D: "#885142",
    d: "#593a34",
    W: "#fff9eb",
    w: "#d8f0ed",
    E: "#201a19",
    R: "#8f2830",
    T: "#d65d67",
    U: "#dfd3bd",
    G: "#7c7c83",
    g: "#a1a1a7",
    q: "#505057",
    N: "#39383f",
    Q: "#221e22",
  },
  wing: {
    ".": null,
    Y: "#f3b51b",
    G: "#8c4a13",
    W: "#fff8c9",
  },
  cloud: { ".": null, W: "#fff8e7", C: "#d9c6d6" },
  mountainFar: { ".": null, M: "#6b4275", L: "#946087", D: "#4b315f" },
  mountainNear: { ".": null, M: "#402b5d", L: "#714164", D: "#2c214d" },
  tile: {
    ".": null,
    K: "#3f241c",
    Y: "#e9a83a",
    L: "#ffd26a",
    G: "#8e692d",
    D: "#704225",
    B: "#4d2b20",
  },
};

const DEFINITIONS = {
  player: {
    palette: PALETTES.player,
    frames: [
      PLAYER_BASE,
      PLAYER_WALK_A,
      PLAYER_WALK_B,
      PLAYER_WALK_C,
      PLAYER_JUMP,
      PLAYER_DOUBLE_JUMP,
      PLAYER_HURT,
    ],
  },
  goldenPlayer: {
    palette: PALETTES.golden,
    frames: [GOLDEN_BASE, GOLDEN_FRAME_B, GOLDEN_FRAME_C],
  },
  transformPlayer: {
    palette: PALETTES.golden,
    frames: [TRANSITION_WHITE, TRANSITION_GOLD, GOLDEN_BASE],
  },
  kabigon: {
    palette: PALETTES.kabigon,
    frames: [KABIGON_BASE, KABIGON_WALK, KABIGON_SLEEP].map((frame) => scaleGrid(frame, 4)),
  },
  shibata: {
    palette: PALETTES.shibata,
    frames: [SHIBATA_BASE, SHIBATA_RUN_B, SHIBATA_RUN_C],
  },
  goldenWing: {
    palette: PALETTES.wing,
    frames: [
      WING_BASE,
      patchRows(WING_BASE, { 0: "..............W.", 1: ".............WWW", 2: ".........YYYY.W." }),
      patchRows(WING_BASE, { 0: "................", 12: ".W.......YYYYY..", 13: "WWW.......YYY...", 14: ".W.........Y...." }),
      patchRows(WING_BASE, { 0: "W...............", 1: "WW..............", 2: "W........YYYY..." }),
    ].map((frame) => scaleGrid(frame, 2)),
  },
  faceIcon: { palette: PALETTES.player, frames: [FACE_ICON] },
  cloud: { palette: PALETTES.cloud, frames: [scaleGrid(CLOUD_A, 2), scaleGrid(CLOUD_B, 2)] },
  mountainFar: {
    palette: PALETTES.mountainFar,
    frames: [scaleGrid(mountainGrid(48, 32, 0), 4), scaleGrid(mountainGrid(48, 32, 1), 4)],
  },
  mountainNear: {
    palette: PALETTES.mountainNear,
    frames: [scaleGrid(mountainGrid(64, 24, 1), 4)],
  },
  groundTop: { palette: PALETTES.tile, frames: [scaleGrid(GROUND_A, 2), scaleGrid(GROUND_B, 2)] },
  dirt: { palette: PALETTES.tile, frames: [scaleGrid(DIRT_A, 2), scaleGrid(DIRT_B, 2)] },
  block: { palette: PALETTES.tile, frames: [scaleGrid(BLOCK_A, 2), scaleGrid(BLOCK_A, 2)] },
};

function compileFrame(frame, palette, name, frameIndex) {
  const width = frame[0].length;
  const height = frame.length;
  if (frame.some((row) => row.length !== width)) {
    throw new Error(`${name} frame ${frameIndex} has inconsistent row widths`);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = false;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const key = frame[y][x];
      if (!(key in palette)) {
        throw new Error(`${name} frame ${frameIndex} uses unknown palette key '${key}'`);
      }
      const color = palette[key];
      if (color) {
        context.fillStyle = color;
        context.fillRect(x, y, 1, 1);
      }
    }
  }

  return canvas;
}

export function createSpriteAtlas() {
  const compiled = new Map();
  for (const [name, definition] of Object.entries(DEFINITIONS)) {
    const frames = definition.frames.map((frame, index) =>
      compileFrame(frame, definition.palette, name, index),
    );
    const width = frames[0].width;
    const height = frames[0].height;
    if (frames.some((frame) => frame.width !== width || frame.height !== height)) {
      throw new Error(`${name} frames must share dimensions`);
    }
    compiled.set(name, { frames, width, height });
  }

  return {
    get(name) {
      const sprite = compiled.get(name);
      if (!sprite) {
        throw new Error(`Unknown sprite '${name}'`);
      }
      return sprite;
    },

    draw(context, name, x, y, frameIndex = 0, options = {}) {
      const sprite = this.get(name);
      const frame = sprite.frames[((frameIndex % sprite.frames.length) + sprite.frames.length) % sprite.frames.length];
      const drawX = Math.round(x);
      const drawY = Math.round(y);
      context.save();
      context.imageSmoothingEnabled = false;
      context.globalAlpha = options.alpha ?? 1;
      if (options.flipX) {
        context.translate(drawX + sprite.width, drawY);
        context.scale(-1, 1);
        context.drawImage(frame, 0, 0);
      } else {
        context.drawImage(frame, drawX, drawY);
      }
      context.restore();
    },
  };
}

export const SPRITE_DEFINITIONS = DEFINITIONS;
