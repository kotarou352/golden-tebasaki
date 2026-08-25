import { LOGICAL_HEIGHT } from "./render.js";
import {
  isSolidAtPixel,
  isSolidTile,
  STAGE_DATA,
  STAGE_PIXEL_WIDTH,
  surfaceYAt,
  TILE_SIZE,
} from "./stage.js";

const EPSILON = 0.001;
const PLAYER_ACCELERATION = 1_450;
const PLAYER_FRICTION = 1_850;
const PLAYER_MAX_SPEED = 185;
const PLAYER_JUMP_SPEED = 430;
const STOMP_BOUNCE_RATIO = 0.65;
const HELD_STOMP_BOUNCE_RATIO = 0.9;
const GRAVITY_RISING_HELD = 760;
const GRAVITY_NORMAL = 1_450;

function approach(value, target, amount) {
  if (value < target) {
    return Math.min(value + amount, target);
  }
  if (value > target) {
    return Math.max(value - amount, target);
  }
  return target;
}

export function rectanglesOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function overlappingTiles(body) {
  return {
    left: Math.floor(body.x / TILE_SIZE),
    right: Math.floor((body.x + body.w - EPSILON) / TILE_SIZE),
    top: Math.floor(body.y / TILE_SIZE),
    bottom: Math.floor((body.y + body.h - EPSILON) / TILE_SIZE),
  };
}

function moveBodyX(body, delta) {
  if (delta === 0) {
    return false;
  }

  body.x += delta;
  const span = overlappingTiles(body);
  let collided = false;
  const columns = [];
  for (let col = span.left; col <= span.right; col += 1) {
    columns.push(col);
  }
  if (delta > 0) {
    columns.reverse();
  }

  for (const col of columns) {
    for (let row = span.top; row <= span.bottom; row += 1) {
      if (!isSolidTile(col, row)) {
        continue;
      }
      collided = true;
      body.x = delta > 0 ? col * TILE_SIZE - body.w : (col + 1) * TILE_SIZE;
      body.vx = 0;
    }
  }
  return collided;
}

function moveBodyY(body, delta) {
  body.onGround = false;
  if (delta === 0) {
    return false;
  }

  body.y += delta;
  const span = overlappingTiles(body);
  let collided = false;
  const rows = [];
  for (let row = span.top; row <= span.bottom; row += 1) {
    rows.push(row);
  }
  if (delta > 0) {
    rows.reverse();
  }

  for (const row of rows) {
    for (let col = span.left; col <= span.right; col += 1) {
      if (!isSolidTile(col, row)) {
        continue;
      }
      collided = true;
      if (delta > 0) {
        body.y = row * TILE_SIZE - body.h;
        body.onGround = true;
      } else {
        body.y = (row + 1) * TILE_SIZE;
      }
      body.vy = 0;
    }
  }
  return collided;
}

export class Player {
  constructor() {
    this.w = 28;
    this.h = 44;
    this.direction = 1;
    this.animationTime = 0;
    this.invincibleTime = 0;
    this.jumpBuffer = 0;
    this.coyoteTime = 0;
    this.airJumpsRemaining = 1;
    this.doubleJumpEffectTime = 0;
    this.previousBottom = 0;
    this.reset(STAGE_DATA.spawn);
  }

  reset(position) {
    this.x = position.x;
    this.y = position.y;
    this.vx = 0;
    this.vy = 0;
    this.onGround = isSolidAtPixel(this.x + this.w / 2, this.y + this.h + 1);
    this.invincibleTime = 0;
    this.jumpBuffer = 0;
    this.coyoteTime = this.onGround ? 0.09 : 0;
    this.airJumpsRemaining = 1;
    this.doubleJumpEffectTime = 0;
    this.previousBottom = this.y + this.h;
  }

  respawn(position) {
    this.reset(position);
    this.invincibleTime = 0.8;
  }

  update(dt, input, handlers) {
    this.previousBottom = this.y + this.h;
    this.animationTime += dt;
    this.invincibleTime = Math.max(0, this.invincibleTime - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.doubleJumpEffectTime = Math.max(0, this.doubleJumpEffectTime - dt);

    if (this.onGround) {
      this.coyoteTime = 0.09;
    } else {
      this.coyoteTime = Math.max(0, this.coyoteTime - dt);
    }

    if (input.consumePressed("jump")) {
      this.jumpBuffer = 0.12;
    }

    const horizontal = Number(input.isDown("right")) - Number(input.isDown("left"));
    if (horizontal !== 0) {
      this.direction = horizontal;
      this.vx = approach(
        this.vx,
        horizontal * PLAYER_MAX_SPEED,
        PLAYER_ACCELERATION * dt,
      );
    } else {
      this.vx = approach(this.vx, 0, PLAYER_FRICTION * dt);
    }

    if (this.jumpBuffer > 0) {
      if (this.coyoteTime > 0) {
        this.vy = -PLAYER_JUMP_SPEED;
        this.onGround = false;
        this.coyoteTime = 0;
        this.jumpBuffer = 0;
      } else if (!this.onGround && this.airJumpsRemaining > 0) {
        this.vy = -PLAYER_JUMP_SPEED;
        this.airJumpsRemaining -= 1;
        this.doubleJumpEffectTime = 0.34;
        this.jumpBuffer = 0;
      }
    }

    const gravity = input.isDown("jump") && this.vy < 0 ? GRAVITY_RISING_HELD : GRAVITY_NORMAL;
    this.vy = Math.min(this.vy + gravity * dt, 700);
    moveBodyX(this, this.vx * dt);
    this.x = Math.max(0, Math.min(STAGE_PIXEL_WIDTH - this.w, this.x));
    moveBodyY(this, this.vy * dt);

    if (this.onGround) {
      this.airJumpsRemaining = 1;
      this.doubleJumpEffectTime = 0;
    }

    if (this.y > LOGICAL_HEIGHT + 80) {
      handlers.onFall();
    }
  }

  takeDamage(sourceX) {
    if (this.invincibleTime > 0) {
      return false;
    }
    this.invincibleTime = 1.5;
    const sourceIsRight = sourceX > this.x + this.w / 2;
    this.vx = sourceIsRight ? -250 : 250;
    this.vy = -285;
    this.onGround = false;
    return true;
  }

  bounceFromStomp(jumpHeld) {
    this.vy = -PLAYER_JUMP_SPEED * (jumpHeld ? HELD_STOMP_BOUNCE_RATIO : STOMP_BOUNCE_RATIO);
    this.onGround = false;
    this.coyoteTime = 0;
    this.jumpBuffer = 0;
    this.airJumpsRemaining = 1;
    this.doubleJumpEffectTime = 0;
  }

  getRect() {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  getFrame() {
    if (this.invincibleTime > 1.15) {
      return 6;
    }
    if (this.doubleJumpEffectTime > 0) {
      return 5;
    }
    if (!this.onGround) {
      return 4;
    }
    if (Math.abs(this.vx) > 20) {
      return 1 + (Math.floor(this.animationTime * 10) % 3);
    }
    return 0;
  }

  render(context, sprites, cameraX) {
    if (this.invincibleTime > 0 && Math.floor(this.invincibleTime * 14) % 2 === 0) {
      return;
    }
    const drawX = this.x - cameraX - 6;
    const drawY = this.y - 20;
    sprites.draw(context, "player", drawX, drawY, this.getFrame(), {
      flipX: this.direction < 0,
    });
    if (this.doubleJumpEffectTime > 0) {
      drawDoubleJumpStars(context, drawX, drawY, this.doubleJumpEffectTime);
    }
  }

  renderGolden(context, sprites, cameraX, time, scale = 1) {
    const frame = Math.floor(time * 8) % 3;
    const sprite = sprites.get("goldenPlayer");
    const drawX = Math.round(this.x - cameraX - 6);
    const drawY = Math.round(this.y - 20);
    context.save();
    context.imageSmoothingEnabled = false;
    if (scale !== 1) {
      context.translate(drawX + sprite.width / 2, drawY + sprite.height / 2);
      context.scale(scale, scale);
      sprites.draw(context, "goldenPlayer", -sprite.width / 2, -sprite.height / 2, frame);
    } else {
      sprites.draw(context, "goldenPlayer", drawX, drawY, frame);
    }
    context.restore();
  }
}

export class Enemy {
  constructor(config) {
    this.type = config.type;
    this.sleeping = Boolean(config.sleeping);
    this.x = config.x;
    this.initialX = config.x;
    this.minX = config.minX;
    this.maxX = config.maxX;
    this.direction = config.direction || -1;
    this.vx = 0;
    this.vy = 0;
    this.onGround = false;
    this.animationTime = Math.random() * 0.5;
    this.defeated = false;
    this.removed = false;
    this.crushTime = 0;

    if (this.type === "kabigon") {
      this.w = 58;
      this.h = 58;
      this.baseSpeed = 42;
    } else {
      this.w = 28;
      this.h = 46;
      this.baseSpeed = 102;
    }
    this.y = surfaceYAt(this.x + this.w / 2) - this.h;
  }

  update(dt, player) {
    this.animationTime += dt;
    if (this.removed) {
      return;
    }
    if (this.defeated) {
      this.crushTime = Math.max(0, this.crushTime - dt);
      if (this.crushTime === 0) {
        this.removed = true;
      }
      return;
    }
    if (this.sleeping) {
      return;
    }

    let speed = this.baseSpeed;
    if (this.type === "shibata" && Math.abs(player.x - this.x) < 230) {
      this.direction = player.x < this.x ? -1 : 1;
      speed = 155;
    }

    if (this.x <= this.minX) {
      this.direction = 1;
    } else if (this.x >= this.maxX) {
      this.direction = -1;
    }

    const aheadX = this.direction > 0 ? this.x + this.w + 3 : this.x - 3;
    const groundProbeY = this.y + this.h + 3;
    if (this.onGround && !isSolidAtPixel(aheadX, groundProbeY)) {
      this.direction *= -1;
    }

    this.vx = this.direction * speed;
    if (moveBodyX(this, this.vx * dt)) {
      this.direction *= -1;
    }
    this.x = Math.max(this.minX, Math.min(this.maxX, this.x));

    this.vy = Math.min(this.vy + GRAVITY_NORMAL * dt, 700);
    moveBodyY(this, this.vy * dt);

    if (this.y > LOGICAL_HEIGHT + 96) {
      this.x = this.initialX;
      this.y = surfaceYAt(this.initialX + this.w / 2) - this.h;
      this.vx = 0;
      this.vy = 0;
    }
  }

  getRect() {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  stomp() {
    if (this.defeated || this.removed) {
      return false;
    }
    this.defeated = true;
    this.crushTime = 0.3;
    this.vx = 0;
    this.vy = 0;
    return true;
  }

  render(context, sprites, cameraX) {
    if (this.removed) {
      return;
    }
    if (this.defeated) {
      this.renderCrushed(context, sprites, cameraX);
      return;
    }

    if (this.type === "kabigon") {
      const frame = this.sleeping ? 2 : Math.floor(this.animationTime * 3) % 2;
      sprites.draw(context, "kabigon", this.x - cameraX - 3, this.y - 6, frame, {
        flipX: this.direction > 0,
      });
      this.renderLabel(context, cameraX, "カビゴン");
      return;
    }

    const frame = Math.floor(this.animationTime * 11) % 3;
    sprites.draw(context, "shibata", this.x - cameraX - 6, this.y - 18, frame, {
      flipX: this.direction > 0,
    });
    this.renderLabel(context, cameraX, "シバター");
  }

  renderCrushed(context, sprites, cameraX) {
    const spriteName = this.type === "kabigon" ? "kabigon" : "shibata";
    const sprite = sprites.get(spriteName);
    const frameIndex = this.type === "kabigon"
      ? this.sleeping ? 2 : Math.floor(this.animationTime * 3) % 2
      : Math.floor(this.animationTime * 11) % 3;
    const frame = sprite.frames[frameIndex];
    const drawX = Math.round(this.x - cameraX - (sprite.width - this.w) / 2);
    const drawY = Math.round(this.y + this.h - sprite.height / 2);
    const flipX = this.direction > 0;
    context.save();
    context.imageSmoothingEnabled = false;
    if (flipX) {
      context.translate(drawX + sprite.width, 0);
      context.scale(-1, 1);
      context.drawImage(frame, 0, drawY, sprite.width, sprite.height / 2);
    } else {
      context.drawImage(frame, drawX, drawY, sprite.width, sprite.height / 2);
    }
    context.restore();
  }

  renderLabel(context, cameraX, label) {
    const centerX = Math.round(this.x - cameraX + this.w / 2);
    const bottomY = Math.round(this.y - (this.type === "shibata" ? 22 : 10));
    context.save();
    context.font = '700 10px "MS Gothic", ui-monospace, monospace';
    context.textAlign = "center";
    context.textBaseline = "middle";
    const width = Math.ceil(context.measureText(label).width) + 8;
    context.fillStyle = "rgba(17, 12, 23, 0.76)";
    context.fillRect(centerX - Math.ceil(width / 2), bottomY - 13, width, 13);
    context.fillStyle = "#fffaf0";
    context.fillText(label, centerX, bottomY - 6);
    context.restore();
  }
}

function drawDoubleJumpStars(context, x, y, time) {
  const progress = 1 - time / 0.34;
  const points = [
    [3 - progress * 5, 43 + progress * 9],
    [36 + progress * 5, 40 + progress * 7],
    [20, 61 + progress * 5],
  ];
  context.save();
  context.fillStyle = time > 0.16 ? "#fff4a6" : "#ffc23c";
  for (const [pointX, pointY] of points) {
    const px = Math.round(x + pointX);
    const py = Math.round(y + pointY);
    context.fillRect(px - 2, py, 5, 1);
    context.fillRect(px, py - 2, 1, 5);
  }
  context.restore();
}

export class GoldenWing {
  constructor() {
    this.x = STAGE_DATA.goal.x;
    this.baseY = STAGE_DATA.goal.y;
    this.y = this.baseY;
    this.w = 32;
    this.h = 32;
    this.time = 0;
  }

  update(dt) {
    this.time += dt;
    this.y = this.baseY + Math.round(Math.sin(this.time * 3.8) * 4);
  }

  getRect() {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  render(context, sprites, cameraX) {
    const frame = Math.floor(this.time * 9) % 4;
    sprites.draw(context, "goldenWing", this.x - cameraX, this.y, frame);
  }
}

export function drawSparkles(context, x, y, time, color = "#fff8c9") {
  const points = [
    { x: -12, y: -7, phase: 0 },
    { x: 38, y: 4, phase: 0.35 },
    { x: 2, y: 49, phase: 0.7 },
    { x: 34, y: 39, phase: 1.05 },
  ];
  context.fillStyle = color;
  for (const point of points) {
    const pulse = Math.sin((time + point.phase) * 8);
    if (pulse < -0.2) {
      continue;
    }
    const px = Math.round(x + point.x);
    const py = Math.round(y + point.y);
    context.fillRect(px - 3, py, 7, 2);
    context.fillRect(px, py - 3, 2, 7);
    if (pulse > 0.65) {
      context.fillRect(px - 1, py - 1, 4, 4);
    }
  }
}
