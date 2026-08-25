const KEY_ACTIONS = new Map([
  ["ArrowLeft", "left"],
  ["KeyA", "left"],
  ["ArrowRight", "right"],
  ["KeyD", "right"],
  ["Space", "jump"],
  ["ArrowUp", "jump"],
  ["KeyW", "jump"],
  ["KeyZ", "jump"],
]);

const PREVENTED_KEYS = new Set([...KEY_ACTIONS.keys(), "Enter"]);

export class InputController {
  constructor(canvas, controlsRoot) {
    this.canvas = canvas;
    this.controlsRoot = controlsRoot;
    this.keyboardDown = new Set();
    this.actionKeyCounts = new Map();
    this.pointerActions = new Map();
    this.pressed = new Set();
    const parameters = new URLSearchParams(window.location.search);
    const localE2eTouch =
      ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) &&
      parameters.get("e2e") === "1" &&
      parameters.get("touch") === "1";
    this.touchCapable =
      localE2eTouch || "ontouchstart" in window || navigator.maxTouchPoints > 0;

    document.body.classList.toggle("touch-capable", this.touchCapable);

    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.releaseAll = this.releaseAll.bind(this);
    this.handleVisibility = this.handleVisibility.bind(this);
    this.handleCanvasPointer = this.handleCanvasPointer.bind(this);

    window.addEventListener("keydown", this.handleKeyDown, { passive: false });
    window.addEventListener("keyup", this.handleKeyUp, { passive: false });
    window.addEventListener("blur", this.releaseAll);
    document.addEventListener("visibilitychange", this.handleVisibility);
    canvas.addEventListener("pointerdown", this.handleCanvasPointer, { passive: false });

    for (const button of controlsRoot.querySelectorAll("[data-action]")) {
      this.bindTouchButton(button);
    }
  }

  handleKeyDown(event) {
    if (PREVENTED_KEYS.has(event.code)) {
      event.preventDefault();
    }

    if (event.repeat || this.keyboardDown.has(event.code)) {
      return;
    }

    this.keyboardDown.add(event.code);
    const action = KEY_ACTIONS.get(event.code);
    if (action) {
      const count = this.actionKeyCounts.get(action) || 0;
      this.actionKeyCounts.set(action, count + 1);
      if (count === 0) {
        this.pressed.add(action);
      }
    }

    if (event.code === "Enter" || event.code === "Space") {
      this.pressed.add("confirm");
    }
  }

  handleKeyUp(event) {
    if (PREVENTED_KEYS.has(event.code)) {
      event.preventDefault();
    }

    if (!this.keyboardDown.delete(event.code)) {
      return;
    }

    const action = KEY_ACTIONS.get(event.code);
    if (action) {
      const count = Math.max(0, (this.actionKeyCounts.get(action) || 1) - 1);
      this.actionKeyCounts.set(action, count);
    }
  }

  handleCanvasPointer(event) {
    if (event.pointerType === "touch") {
      event.preventDefault();
    }
    this.pressed.add("confirm");
    this.canvas.focus({ preventScroll: true });
  }

  bindTouchButton(button) {
    const action = button.dataset.action;

    const press = (event) => {
      event.preventDefault();
      event.stopPropagation();
      const wasDown = this.isDown(action);
      this.pointerActions.set(event.pointerId, { action, button });
      button.classList.add("is-pressed");
      try {
        button.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is an enhancement; pointercancel still clears input.
      }
      if (!wasDown) {
        this.pressed.add(action);
      }
    };

    const release = (event) => {
      const binding = this.pointerActions.get(event.pointerId);
      if (!binding || binding.button !== button) {
        return;
      }
      event.preventDefault();
      this.pointerActions.delete(event.pointerId);
      if (![...this.pointerActions.values()].some((item) => item.button === button)) {
        button.classList.remove("is-pressed");
      }
    };

    button.addEventListener("pointerdown", press, { passive: false });
    button.addEventListener("pointerup", release, { passive: false });
    button.addEventListener("pointercancel", release, { passive: false });
    button.addEventListener("lostpointercapture", release, { passive: false });
    button.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  isDown(action) {
    const keyboard = (this.actionKeyCounts.get(action) || 0) > 0;
    const pointer = [...this.pointerActions.values()].some((item) => item.action === action);
    return keyboard || pointer;
  }

  consumePressed(action) {
    return this.pressed.delete(action);
  }

  clearTransient() {
    this.pressed.clear();
  }

  releaseAll() {
    this.keyboardDown.clear();
    this.actionKeyCounts.clear();
    this.pointerActions.clear();
    this.pressed.clear();
    for (const button of this.controlsRoot.querySelectorAll(".is-pressed")) {
      button.classList.remove("is-pressed");
    }
  }

  handleVisibility() {
    if (document.hidden) {
      this.releaseAll();
    }
  }
}
