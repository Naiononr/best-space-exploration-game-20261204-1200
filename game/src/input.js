// Keyboard and mouse: held keys as a live direction set, one-shot actions as a queue
// the loop drains each frame, and clicks translated into world coordinates for NAV.
export const ACTION_CONFIRM = 1 << 0;
export const ACTION_PAUSE = 1 << 1;
export const ACTION_MUTE = 1 << 2;
export const ACTION_RESTART = 1 << 3;

const KEYMAP = {
  ArrowUp: 'thrust', KeyW: 'thrust',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'brake', KeyS: 'brake',
  KeyE: 'scan',
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let click = null; // { x, y } in canvas pixels, consumed by the loop

  function onKeyDown(event) {
    if (event.repeat) return;
    const mapped = KEYMAP[event.code];
    if (mapped) {
      held.add(mapped);
      event.preventDefault();
    }
    if (event.code === 'Enter' || event.code === 'Space') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    }
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
  }

  function onKeyUp(event) {
    const mapped = KEYMAP[event.code];
    if (mapped) held.delete(mapped);
  }

  function onMouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    /** -1, 0 or 1 from the held steer keys. */
    turn() {
      return (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    },
    thrust() {
      return held.has('thrust');
    },
    brake() {
      return held.has('brake');
    },
    scan() {
      return held.has('scan');
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
