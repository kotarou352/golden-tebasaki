import { drawSparkles, Enemy, GoldenWing, Player, rectanglesOverlap } from "./entities.js";
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "./render.js";
import {
  clampCamera,
  drawStageBackground,
  drawStageTiles,
  STAGE_DATA,
  STAGE_PIXEL_WIDTH,
  surfaceYAt,
  TILE_SIZE,
} from "./stage.js";

function fillScreen(context, top, bottom) {
  const gradient = context.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  context.fillStyle = gradient;
  context.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
}

function centeredText(context, text, y, size, color, shadow = "#1d102a") {
  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `900 ${size}px ui-monospace, "MS Gothic", monospace`;
  context.fillStyle = shadow;
  context.fillText(text, LOGICAL_WIDTH / 2 + 3, y + 4);
  context.fillStyle = color;
  context.fillText(text, LOGICAL_WIDTH / 2, y);
  context.restore();
}

function drawPixelPanel(context, x, y, width, height, fill = "rgba(18, 10, 34, 0.82)") {
  context.fillStyle = "#4c2d50";
  context.fillRect(x - 4, y - 4, width + 8, height + 8);
  context.fillStyle = "#ffc93d";
  context.fillRect(x - 2, y - 2, width + 4, height + 4);
  context.fillStyle = fill;
  context.fillRect(x, y, width, height);
}

function drawSpeechBubble(context, text, x, y, width, height) {
  context.save();
  context.fillStyle = "#2a1730";
  context.fillRect(x - 4, y - 4, width + 8, height + 8);
  context.fillRect(x - 12, y + 19, 12, 10);
  context.fillRect(x - 8, y + 27, 8, 8);
  context.fillStyle = "#fff4cf";
  context.fillRect(x, y, width, height);
  context.fillRect(x - 8, y + 21, 8, 6);
  context.fillRect(x - 4, y + 27, 4, 4);
  context.fillStyle = "#351d34";
  context.font = '900 20px ui-monospace, "MS Gothic", monospace';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, x + width / 2, y + height / 2 + 1);
  context.restore();
}

function drawTitleSparkles(context, time) {
  const points = [
    [64, 52, 0],
    [132, 102, 0.6],
    [516, 70, 1.2],
    [574, 132, 1.8],
    [89, 294, 2.4],
    [544, 302, 3],
  ];
  context.fillStyle = "#fff4a8";
  for (const [x, y, phase] of points) {
    const pulse = Math.sin(time * 4 + phase);
    const arm = pulse > 0.35 ? 5 : 3;
    context.fillRect(x - arm, y, arm * 2 + 1, 2);
    context.fillRect(x, y - arm, 2, arm * 2 + 1);
  }
}

export class TitleScene {
  constructor(game) {
    this.game = game;
    this.time = 0;
  }

  update(dt) {
    this.time += dt;
    if (this.game.input.consumePressed("confirm")) {
      this.game.changeScene("play");
    }
  }

  render(context) {
    fillScreen(context, "#1c1240", "#6a2947");
    drawTitleSparkles(context, this.time);

    context.fillStyle = "#34204d";
    for (let x = -40; x < LOGICAL_WIDTH + 60; x += 86) {
      context.fillRect(x, 286, 62, 74);
      context.fillStyle = "#482553";
      context.fillRect(x + 10, 274, 42, 86);
      context.fillStyle = "#34204d";
    }

    const wing = this.game.sprites.get("goldenWing");
    context.save();
    context.translate(LOGICAL_WIDTH / 2, 72);
    context.rotate(Math.sin(this.time * 2.4) * 0.09);
    context.scale(1.8, 1.8);
    this.game.sprites.draw(
      context,
      "goldenWing",
      -wing.width / 2,
      -wing.height / 2,
      Math.floor(this.time * 9) % 4,
    );
    context.restore();

    centeredText(context, "黄色く輝く", 132, 34, "#fff0a5");
    centeredText(context, "黄金の手羽先", 174, 46, "#ffc128", "#6d2b18");

    drawPixelPanel(context, 112, 212, 416, 108);
    if (Math.floor(this.time * 2.4) % 2 === 0) {
      centeredText(context, "PUSH START / タップでスタート", 238, 18, "#fff6cf");
    }
    centeredText(context, "移動  ← → / A D    ジャンプ  SPACE / ↑ / W / Z", 270, 12, "#e3d4ec");
    centeredText(context, "空中でもう一度ジャンプで二段ジャンプ！", 290, 12, "#fff0b0");
    centeredText(context, "敵を上から踏み倒して黄金の手羽先へ", 308, 12, "#ffd46b");

    context.fillStyle = "#f8df9a";
    context.font = "700 11px ui-monospace, monospace";
    context.textAlign = "center";
    context.fillText("ONE STAGE PIXEL ACTION", LOGICAL_WIDTH / 2, 344);
  }

  snapshot() {
    return { scene: "title", time: this.time };
  }
}

export class PlayScene {
  constructor(game) {
    this.game = game;
    this.player = new Player();
    this.enemies = STAGE_DATA.enemies.map((config) => new Enemy(config));
    this.goal = new GoldenWing();
    this.lives = 3;
    this.cameraX = 0;
    this.time = 0;
    this.transformTime = -1;
    this.damageCount = 0;
    this.fallCount = 0;
    this.stompCount = 0;
  }

  update(dt) {
    this.time += dt;
    this.goal.update(dt);

    if (this.transformTime >= 0) {
      this.transformTime += dt;
      if (this.transformTime >= 1.8) {
        this.game.changeScene("clear");
      }
      return;
    }

    this.player.update(dt, this.game.input, {
      onFall: () => this.handleFall(),
    });
    if (this.game.currentScene !== this) {
      return;
    }

    const targetCamera = clampCamera(
      this.player.x + this.player.w / 2 - LOGICAL_WIDTH * 0.42,
    );
    this.cameraX += (targetCamera - this.cameraX) * Math.min(1, dt * 7.5);
    this.cameraX = clampCamera(this.cameraX);

    if (rectanglesOverlap(this.player.getRect(), this.goal.getRect())) {
      this.beginTransform();
      return;
    }

    for (const enemy of this.enemies) {
      enemy.update(dt, this.player);
    }

    for (const enemy of this.enemies) {
      if (enemy.defeated || enemy.removed) {
        continue;
      }
      if (rectanglesOverlap(this.player.getRect(), enemy.getRect())) {
        const landedFromAbove =
          this.player.vy > 0 && this.player.previousBottom <= enemy.y + 10;
        if (landedFromAbove && enemy.stomp()) {
          this.stompCount += 1;
          this.player.bounceFromStomp(this.game.input.isDown("jump"));
        } else {
          this.handleDamage(enemy);
        }
        break;
      }
    }
  }

  handleDamage(enemy) {
    if (!this.player.takeDamage(enemy.x + enemy.w / 2)) {
      return;
    }
    this.damageCount += 1;
    this.lives -= 1;
    if (this.lives <= 0) {
      this.game.changeScene("gameover");
    }
  }

  handleFall() {
    this.fallCount += 1;
    this.lives -= 1;
    if (this.lives <= 0) {
      this.game.changeScene("gameover");
      return;
    }
    const respawn = STAGE_DATA.spawn;
    this.player.respawn(respawn);
    this.cameraX = clampCamera(respawn.x - LOGICAL_WIDTH * 0.35);
  }

  beginTransform() {
    if (this.transformTime >= 0) {
      return;
    }
    this.transformTime = 0;
    this.player.vx = 0;
    this.player.vy = 0;
    this.game.input.clearTransient();
  }

  render(context) {
    const camera = Math.round(this.cameraX);
    drawStageBackground(context, this.game.sprites, camera, this.time);
    drawStageTiles(context, this.game.sprites, camera);

    if (this.transformTime < 0) {
      this.goal.render(context, this.game.sprites, camera);
    }

    for (const enemy of this.enemies) {
      enemy.render(context, this.game.sprites, camera);
    }

    if (this.transformTime < 0) {
      this.player.render(context, this.game.sprites, camera);
    } else {
      this.renderTransformation(context, camera);
    }

    this.renderHud(context);
  }

  renderTransformation(context, camera) {
    const x = Math.round(this.player.x - camera - 6);
    const y = Math.round(this.player.y - 20);
    if (this.transformTime < 0.22) {
      this.player.render(context, this.game.sprites, camera);
      const flash = 0.18 + Math.sin((this.transformTime / 0.22) * Math.PI) * 0.74;
      context.fillStyle = `rgba(255, 255, 235, ${flash})`;
      context.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      this.game.sprites.draw(context, "transformPlayer", x, y, 0);
      return;
    }

    if (this.transformTime < 0.62) {
      const frame = this.transformTime < 0.42 ? 0 : 1;
      this.game.sprites.draw(context, "transformPlayer", x, y, frame);
      drawSparkles(context, x, y, this.transformTime);
      return;
    }

    this.player.renderGolden(context, this.game.sprites, camera, this.transformTime);
    drawSparkles(context, x, y, this.transformTime);
    if (this.transformTime > 1.05) {
      centeredText(context, "黄金手羽先へ変身！", 92, 24, "#fff3a0", "#743d13");
      centeredText(context, "恥を知れ！", 124, 26, "#fff8d2", "#742a21");
    }
  }

  renderHud(context) {
    context.fillStyle = "rgba(17, 10, 31, 0.78)";
    context.fillRect(12, 12, 142, 36);
    context.fillStyle = "#ffc740";
    context.fillRect(12, 12, 142, 3);
    this.game.sprites.draw(context, "faceIcon", 20, 14, 0);
    context.fillStyle = "#fff5d2";
    context.font = "900 17px ui-monospace, monospace";
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillText(`× ${this.lives}`, 43, 31);

    const progressX = 460;
    const progressWidth = 150;
    context.fillStyle = "rgba(17, 10, 31, 0.72)";
    context.fillRect(progressX, 18, progressWidth, 20);
    context.fillStyle = "#5d4265";
    context.fillRect(progressX + 8, 27, progressWidth - 28, 3);
    const ratio = Math.max(0, Math.min(1, this.player.x / (STAGE_PIXEL_WIDTH - TILE_SIZE * 3)));
    context.fillStyle = "#ffd34d";
    context.fillRect(progressX + 8, 27, Math.round((progressWidth - 28) * ratio), 3);
    this.game.sprites.draw(context, "goldenWing", progressX + progressWidth - 24, 20, 0);

  }

  warp(anchor) {
    const enemyOfType = (type, index = 0) => this.enemies.filter((enemy) => enemy.type === type)[index];
    const anchors = {
      flatStart: { x: 4 * TILE_SIZE, y: surfaceYAt(4 * TILE_SIZE) - this.player.h },
      beforeFirstPit: {
        x: 18 * TILE_SIZE - this.player.w - 2,
        y: surfaceYAt(17 * TILE_SIZE) - this.player.h,
      },
      overFirstPit: { x: 18.5 * TILE_SIZE, y: STAGE_DATA.spawn.y },
      beforeShibata: { x: 27.3 * TILE_SIZE, y: surfaceYAt(27.3 * TILE_SIZE) - this.player.h },
      beforeKabigon: { x: 66 * TILE_SIZE, y: surfaceYAt(66 * TILE_SIZE) - this.player.h },
      beforeGoal: {
        x: STAGE_DATA.goal.x - this.player.w - 2,
        y: surfaceYAt(STAGE_DATA.goal.x - this.player.w - 2) - this.player.h,
      },
      touchingGoal: {
        x: STAGE_DATA.goal.x - this.player.w + 1,
        y: STAGE_DATA.goal.y - 12,
      },
    };
    const shibata = enemyOfType("shibata");
    const kabigon = enemyOfType("kabigon");
    anchors.aboveShibata = {
      x: shibata.x + shibata.w / 2 - this.player.w / 2,
      y: shibata.y - this.player.h - 18,
    };
    anchors.aboveKabigon = {
      x: kabigon.x + kabigon.w / 2 - this.player.w / 2,
      y: kabigon.y - this.player.h - 18,
    };

    const target = anchors[anchor];
    if (!target) {
      throw new Error(`Unknown E2E anchor '${anchor}'`);
    }
    this.player.reset(target);
    this.cameraX = clampCamera(target.x - LOGICAL_WIDTH * 0.4);
  }

  setOneLife() {
    this.lives = 1;
  }

  snapshot() {
    return {
      scene: "play",
      phase: this.transformTime < 0 ? "playing" : "transforming",
      time: this.time,
      lives: this.lives,
      cameraX: this.cameraX,
      transformTime: this.transformTime,
      damageCount: this.damageCount,
      fallCount: this.fallCount,
      stompCount: this.stompCount,
      activeEnemyCount: this.enemies.filter((enemy) => !enemy.removed).length,
      defeatedEnemyCount: this.enemies.filter((enemy) => enemy.defeated).length,
      player: {
        x: this.player.x,
        y: this.player.y,
        vx: this.player.vx,
        vy: this.player.vy,
        onGround: this.player.onGround,
        invincibleTime: this.player.invincibleTime,
        previousBottom: this.player.previousBottom,
        airJumpsRemaining: this.player.airJumpsRemaining,
        doubleJumpEffectTime: this.player.doubleJumpEffectTime,
      },
    };
  }
}

export class ClearScene {
  constructor(game) {
    this.game = game;
    this.time = 0;
  }

  update(dt) {
    this.time += dt;
    if (this.time > 0.35 && this.game.input.consumePressed("confirm")) {
      this.game.changeScene("title");
    }
  }

  render(context) {
    fillScreen(context, "#4a2352", "#d5723d");
    drawTitleSparkles(context, this.time * 1.6);
    centeredText(context, "STAGE CLEAR!", 48, 38, "#fff3a1", "#783814");
    centeredText(context, "黄金の手羽先になった！", 88, 20, "#fff7d1", "#5a2544");

    const sprite = this.game.sprites.get("goldenPlayer");
    context.save();
    context.translate(LOGICAL_WIDTH / 2, 184 + Math.round(Math.sin(this.time * 3) * 4));
    context.scale(3, 3);
    this.game.sprites.draw(
      context,
      "goldenPlayer",
      -sprite.width / 2,
      -sprite.height / 2,
      Math.floor(this.time * 8) % 3,
    );
    context.restore();
    drawSparkles(context, LOGICAL_WIDTH / 2 - 16, 160, this.time * 1.3);
    drawSpeechBubble(context, "恥を知れ！", 402, 124, 142, 40);

    drawPixelPanel(context, 156, 286, 328, 42);
    if (Math.floor(this.time * 2.5) % 2 === 0) {
      centeredText(context, "もう一度  Enter / タップ", 307, 17, "#fff7ce");
    }
  }

  snapshot() {
    return { scene: "clear", time: this.time, form: "goldenWing" };
  }
}

export class GameOverScene {
  constructor(game) {
    this.game = game;
    this.time = 0;
  }

  update(dt) {
    this.time += dt;
    if (this.time > 0.3 && this.game.input.consumePressed("confirm")) {
      this.game.changeScene("title");
    }
  }

  render(context) {
    fillScreen(context, "#190e24", "#4c172c");
    context.fillStyle = "#2f1530";
    for (let y = 0; y < LOGICAL_HEIGHT; y += 32) {
      for (let x = (y / 32) % 2 ? 16 : 0; x < LOGICAL_WIDTH; x += 32) {
        context.fillRect(x, y, 16, 16);
      }
    }
    centeredText(context, "GAME OVER", 126, 52, "#ff765d", "#3b1019");
    this.game.sprites.draw(context, "faceIcon", LOGICAL_WIDTH / 2 - 16, 176, 0);
    centeredText(context, "黄金の手羽先は、まだ遠い…", 226, 17, "#f2d3d1");
    if (Math.floor(this.time * 2.5) % 2 === 0) {
      centeredText(context, "Enter / タップでタイトルへ", 282, 16, "#ffd06a");
    }
  }

  snapshot() {
    return { scene: "gameover", time: this.time };
  }
}
