// Keyboard + mouse input. Keys are tracked as a set; toggles fire once per press.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.pointer = { down: false, x: 0, y: 0 };
    this.clicks = [];
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', (e) => {
      this.pointer = { down: true, x: e.clientX, y: e.clientY };
      this.clicks.push({ x: e.clientX, y: e.clientY });
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.pointer.down) { this.pointer.x = e.clientX; this.pointer.y = e.clientY; }
    });
    window.addEventListener('pointerup', () => { this.pointer.down = false; });
  }
  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  justPressed(code) { return this.pressed.has(code); }
  endFrame() { this.pressed.clear(); this.clicks.length = 0; }

  // Flight controls for this frame: pitch/roll in -1..1, throttle rate, toggles.
  flightControls(W, H) {
    let pitch = 0, roll = 0;
    if (this.down('KeyW', 'ArrowUp')) pitch -= 1;       // W = nose down (stick forward)
    if (this.down('KeyS', 'ArrowDown')) pitch += 1;     // S = pull back, climb
    if (this.down('KeyA', 'ArrowLeft')) roll -= 1;
    if (this.down('KeyD', 'ArrowRight')) roll += 1;
    if (this.pointer.down) {
      roll += Math.max(-1, Math.min(1, (this.pointer.x - W / 2) / (W * 0.28)));
      pitch += Math.max(-1, Math.min(1, (H * 0.42 - this.pointer.y) / (H * 0.3)));
    }
    let throttleDelta = 0;
    if (this.down('ShiftLeft', 'ShiftRight', 'KeyR')) throttleDelta += 1;
    if (this.down('ControlLeft', 'ControlRight', 'KeyV')) throttleDelta -= 1;
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      throttleDelta,
      flapToggle: this.justPressed('KeyF'),
      gearToggle: this.justPressed('KeyG'),
    };
  }
}
