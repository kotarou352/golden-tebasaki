export const LOGICAL_WIDTH = 640;
export const LOGICAL_HEIGHT = 360;

export class PixelRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.displayContext = canvas.getContext("2d", { alpha: false });
    this.buffer = document.createElement("canvas");
    this.buffer.width = LOGICAL_WIDTH;
    this.buffer.height = LOGICAL_HEIGHT;
    this.context = this.buffer.getContext("2d", { alpha: false });
    this.context.imageSmoothingEnabled = false;
    this.metrics = null;
    const parameters = new URLSearchParams(window.location.search);
    const requestedDpr = Number(parameters.get("dpr"));
    const localE2e =
      ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) &&
      parameters.get("e2e") === "1";
    this.dprOverride =
      localE2e && Number.isFinite(requestedDpr) && requestedDpr >= 0.25 && requestedDpr <= 8
        ? requestedDpr
        : null;

    this.resize = this.resize.bind(this);
    window.addEventListener("resize", this.resize, { passive: true });
    window.addEventListener("orientationchange", this.resize, { passive: true });
    this.resize();
  }

  resize() {
    const viewportWidth = Math.max(1, window.innerWidth);
    const viewportHeight = Math.max(1, window.innerHeight);
    const dpr = this.dprOverride ?? Math.max(1, window.devicePixelRatio || 1);
    const physicalFit = Math.min(
      (viewportWidth * dpr) / LOGICAL_WIDTH,
      (viewportHeight * dpr) / LOGICAL_HEIGHT,
    );
    const integerScale = Math.floor(physicalFit);

    let backingWidth;
    let backingHeight;
    let cssWidth;
    let cssHeight;
    let mode;
    let scale;

    if (integerScale >= 1 && integerScale / physicalFit >= 0.8) {
      scale = integerScale;
      backingWidth = LOGICAL_WIDTH * scale;
      backingHeight = LOGICAL_HEIGHT * scale;
      cssWidth = backingWidth / dpr;
      cssHeight = backingHeight / dpr;
      mode = "integer";
    } else {
      const cssFit = Math.min(viewportWidth / LOGICAL_WIDTH, viewportHeight / LOGICAL_HEIGHT);
      scale = cssFit * dpr;
      cssWidth = LOGICAL_WIDTH * cssFit;
      cssHeight = LOGICAL_HEIGHT * cssFit;
      backingWidth = Math.max(1, Math.round(cssWidth * dpr));
      backingHeight = Math.max(1, Math.round(cssHeight * dpr));
      mode = "fit";
    }

    if (this.canvas.width !== backingWidth || this.canvas.height !== backingHeight) {
      this.canvas.width = backingWidth;
      this.canvas.height = backingHeight;
    }

    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;
    this.displayContext = this.canvas.getContext("2d", { alpha: false });
    this.displayContext.imageSmoothingEnabled = false;
    this.context.imageSmoothingEnabled = false;
    this.metrics = {
      viewportWidth,
      viewportHeight,
      dpr,
      scale,
      integerScale,
      mode,
      backingWidth,
      backingHeight,
      cssWidth,
      cssHeight,
      dprOverridden: this.dprOverride !== null,
    };
  }

  present() {
    const context = this.displayContext;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.imageSmoothingEnabled = false;
    context.fillStyle = "#05040b";
    context.fillRect(0, 0, this.canvas.width, this.canvas.height);
    context.drawImage(this.buffer, 0, 0, this.canvas.width, this.canvas.height);
  }

  destroy() {
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("orientationchange", this.resize);
  }
}
