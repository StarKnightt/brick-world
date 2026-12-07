// Keyboard, mouse look (pointer lock, with drag as the fallback), and a floating thumb stick on touch screens.
import { clamp } from '../core/math.js';

const KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  brake: ['Space'],
};
// a locked mouse reports raw counts, so each one turns the camera far less than a dragged pixel:
// a full circle is about 13 cm of travel on an 800 dpi mouse
const LOCKED = 0.25;

export function createInput(canvas, { onAction, onGesture, onLock, canLook = () => true, stick }) {
  const held = new Set();
  const look = { dx: 0, dy: 0, dragging: false, touched: 0 };
  const touch = { id: null, x0: 0, y0: 0, x: 0, y: 0 };
  let lookId = null, lastX = 0, lastY = 0;
  let active = false;

  const down = (name) => KEYS[name].some((k) => held.has(k));

  // ---- pointer lock ---------------------------------------------------------------
  const lock = { on: false, failed: false, supported: typeof canvas.requestPointerLock === 'function' };
  let freedAt = -1e9;

  const ask = (options) => {
    try { return canvas.requestPointerLock(options); } catch (e) { return Promise.reject(e); }
  };
  function requestLock() {
    // older browsers return nothing and only fire the events
    ask({ unadjustedMovement: true })?.catch?.((e) => {
      // raw movement is not available everywhere: ask again for the ordinary kind
      if (e?.name === 'NotSupportedError') ask()?.catch?.(() => {});
    });
  }
  document.addEventListener('pointerlockchange', () => {
    lock.on = document.pointerLockElement === canvas;
    if (lock.on) {
      lock.failed = false;
      lookId = null;
      look.dragging = false;
    } else freedAt = performance.now();
    onLock?.(lock);
  });
  document.addEventListener('pointerlockerror', () => {
    // for a moment after Esc the browser refuses; that is no reason to give up on it
    if (performance.now() - freedAt > 1500) lock.failed = true;
    onLock?.(lock);
  });
  document.addEventListener('mousemove', (e) => {
    if (!lock.on || !canLook()) return;
    // Chrome can report one wild jump while locked
    look.dx += clamp(e.movementX, -250, 250) * LOCKED;
    look.dy += clamp(e.movementY, -250, 250) * LOCKED;
  });

  addEventListener('keydown', (e) => {
    onGesture?.();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    active = true;
    const action = { KeyC: 'cinematic', KeyM: 'sound', KeyR: 'rebuild', KeyH: 'hud', Escape: 'escape', KeyN: 'next' }[e.code];
    if (action) onAction?.(action);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  const release = () => {
    held.clear();
    touch.id = null;
    lookId = null;
    look.dragging = false;
    look.dx = look.dy = 0;
    stick?.hide();
  };
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });

  canvas.addEventListener('pointerdown', (e) => {
    onGesture?.();
    if (lock.on) return;
    // a pointer cannot be both captured and locked; if the lock is refused this press carries on as a drag
    if (e.pointerType === 'mouse' && e.button === 0 && lock.supported && canLook()) requestLock();
    else canvas.setPointerCapture?.(e.pointerId);
    if (e.pointerType === 'touch' && touch.id === null && e.clientX < innerWidth * 0.55) {
      Object.assign(touch, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 });
      stick?.show(e.clientX, e.clientY);
      active = true;
    } else if (lookId === null) {
      lookId = e.pointerId;
      lastX = e.clientX; lastY = e.clientY;
      look.dragging = true;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === touch.id) {
      touch.x = clamp((e.clientX - touch.x0) / 56, -1, 1);
      touch.y = clamp((e.clientY - touch.y0) / 56, -1, 1);
      stick?.move(touch.x, touch.y);
    } else if (e.pointerId === lookId) {
      // an uncaptured mouse can be let go outside the window without telling us
      if (e.pointerType === 'mouse' && e.buttons === 0) { end(e); return; }
      look.dx += e.clientX - lastX;
      look.dy += e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
    }
  });
  const end = (e) => {
    if (e.pointerId === touch.id) { touch.id = null; touch.x = touch.y = 0; stick?.hide(); }
    if (e.pointerId === lookId) { lookId = null; look.dragging = false; }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function read() {
    let throttle = (down('up') ? 1 : 0) - (down('down') ? 1 : 0);
    let steer = (down('right') ? 1 : 0) - (down('left') ? 1 : 0);
    if (touch.id !== null) {
      const dead = (v) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86);
      throttle = -dead(touch.y);
      steer = dead(touch.x);
      // pushing sideways alone still creeps forward, so a thumb can turn from standstill
      if (throttle === 0 && Math.abs(steer) > 0.5) throttle = 0.35;
    }
    return { throttle, steer, brake: down('brake') };
  }

  return {
    read, look, release, lock,
    get active() { return active; },
    consumeLook() {
      const v = [look.dx, look.dy];
      look.dx = look.dy = 0;
      return v;
    },
  };
}
