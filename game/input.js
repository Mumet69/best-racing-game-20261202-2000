// input.js — keyboard (Arrows / WASD) and mouse. The game never needs more
// than this: drive with the keys, start/pause/restart with the mouse.

export function makeInput() {
  return {
    keys: new Set(),
    up: false,
    down: false,
    left: false,
    right: false,
  };
}

const KEY_MAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

export function attachInput(input, onPauseKey) {
  window.addEventListener('keydown', (event) => {
    const action = KEY_MAP[event.code];
    if (action) {
      input.keys.add(event.code);
      input[action] = true;
      event.preventDefault();
    }
    if (event.code === 'KeyP' || event.code === 'Escape') onPauseKey();
  });
  window.addEventListener('keyup', (event) => {
    const action = KEY_MAP[event.code];
    if (action) {
      input.keys.delete(event.code);
      // Still held by the other key of the pair? Recompute from the set.
      input[action] = [...input.keys].some((code) => KEY_MAP[code] === action);
    }
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.up = input.down = input.left = input.right = false;
  });
}

export function driveFromInput(input) {
  return {
    throttle: (input.up ? 1 : 0) + (input.down ? -1 : 0),
    steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
  };
}
