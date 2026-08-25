import { InputController } from "./input.js";
import { PixelRenderer } from "./render.js";
import { ClearScene, GameOverScene, PlayScene, TitleScene } from "./scenes.js";
import { createSpriteAtlas } from "./sprites.js";

const FIXED_STEP = 1 / 60;
const MAX_FRAME_DELTA = 0.1;
const MAX_STEPS_PER_FRAME = 8;

class Game {
  constructor(canvas, touchControls) {
    this.renderer = new PixelRenderer(canvas);
    this.sprites = createSpriteAtlas();
    this.input = new InputController(canvas, touchControls);
    this.currentScene = null;
    this.sceneName = "";
    this.changeScene("title");
  }

  changeScene(name) {
    const scenes = {
      title: TitleScene,
      play: PlayScene,
      clear: ClearScene,
      gameover: GameOverScene,
    };
    const Scene = scenes[name];
    if (!Scene) {
      throw new Error(`Unknown scene '${name}'`);
    }
    this.input.clearTransient();
    this.sceneName = name;
    this.currentScene = new Scene(this);
    document.body.classList.toggle("is-playing", name === "play");
  }

  update(dt) {
    this.currentScene.update(dt);
  }

  render() {
    const context = this.renderer.context;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.imageSmoothingEnabled = false;
    context.clearRect(0, 0, this.renderer.buffer.width, this.renderer.buffer.height);
    this.currentScene.render(context);
    this.renderer.present();
    if (this.e2eEnabled) {
      this.renderer.canvas.dataset.e2eState = JSON.stringify(this.snapshot());
    }
  }

  snapshot() {
    return {
      ...this.currentScene.snapshot(),
      render: { ...this.renderer.metrics },
      smoothing: {
        logical: this.renderer.context.imageSmoothingEnabled,
        display: this.renderer.displayContext.imageSmoothingEnabled,
      },
      input: {
        left: this.input.isDown("left"),
        right: this.input.isDown("right"),
        jump: this.input.isDown("jump"),
        touchCapable: this.input.touchCapable,
      },
    };
  }
}

const canvas = document.querySelector("#game-canvas");
const touchControls = document.querySelector("#touch-controls");
if (!(canvas instanceof HTMLCanvasElement) || !(touchControls instanceof HTMLElement)) {
  throw new Error("Game UI could not be initialized");
}

const game = new Game(canvas, touchControls);

const parameters = new URLSearchParams(window.location.search);
const isLocalHost = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);
const e2eEnabled = parameters.get("e2e") === "1";
game.e2eEnabled = isLocalHost && e2eEnabled;
if (isLocalHost && e2eEnabled) {
  const requirePlayScene = () => {
    if (!(game.currentScene instanceof PlayScene)) {
      throw new Error("E2E action requires the play scene");
    }
    return game.currentScene;
  };

  Object.defineProperty(window, "__TEBASAKI_E2E__", {
    configurable: false,
    writable: false,
    value: Object.freeze({
      snapshot: () => structuredClone(game.snapshot()),
      warp: (anchor) => requirePlayScene().warp(anchor),
      setOneLife: () => requirePlayScene().setOneLife(),
    }),
  });

  if (parameters.get("scene") === "play") {
    game.changeScene("play");
    const anchor = parameters.get("anchor");
    if (anchor) {
      requirePlayScene().warp(anchor);
    }
    if (parameters.get("lives") === "1") {
      requirePlayScene().setOneLife();
    }
  }
}

let previousTime = performance.now();
let accumulator = 0;

function frame(now) {
  const frameDelta = Math.min(MAX_FRAME_DELTA, Math.max(0, (now - previousTime) / 1_000));
  previousTime = now;
  accumulator += frameDelta;

  let steps = 0;
  while (accumulator >= FIXED_STEP && steps < MAX_STEPS_PER_FRAME) {
    game.update(FIXED_STEP);
    accumulator -= FIXED_STEP;
    steps += 1;
  }
  if (steps === MAX_STEPS_PER_FRAME) {
    accumulator = 0;
  }

  game.render();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
