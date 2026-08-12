import { normalize } from './geometry';

export type GameAction = 'up' | 'down' | 'left' | 'right' | 'roll';

const KEY_BINDINGS: Record<string, GameAction> = {
  w: 'up',
  arrowup: 'up',
  s: 'down',
  arrowdown: 'down',
  a: 'left',
  arrowleft: 'left',
  d: 'right',
  arrowright: 'right',
  ' ': 'roll',
};

export type KeyboardState = {
  pressed: Record<GameAction, boolean>;
  /** Normalized movement vector from the currently pressed direction keys. */
  moveVector: () => { dx: number; dy: number };
  dispose: () => void;
};

export function createKeyboardState(): KeyboardState {
  const pressed: Record<GameAction, boolean> = {
    up: false,
    down: false,
    left: false,
    right: false,
    roll: false,
  };

  const setFromEvent = (e: KeyboardEvent, value: boolean) => {
    const action = KEY_BINDINGS[e.key.toLowerCase()];
    if (action) pressed[action] = value;
  };

  const onKeyDown = (e: KeyboardEvent) => setFromEvent(e, true);
  const onKeyUp = (e: KeyboardEvent) => setFromEvent(e, false);

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  return {
    pressed,
    moveVector: () =>
      normalize(
        (pressed.right ? 1 : 0) - (pressed.left ? 1 : 0),
        (pressed.down ? 1 : 0) - (pressed.up ? 1 : 0),
      ),
    dispose: () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
}

export type MouseState = {
  x: number;
  y: number;
  down: boolean;
  dispose: () => void;
};

/** Tracks pointer position in canvas-local coordinates plus button state. */
export function createMouseState(canvas: HTMLCanvasElement): MouseState {
  const state: MouseState = { x: 0, y: 0, down: false, dispose: () => {} };

  const onMouseMove = (e: MouseEvent) => {
    const rect = canvas.getBoundingClientRect();
    state.x = e.clientX - rect.left;
    state.y = e.clientY - rect.top;
  };
  const onMouseDown = () => {
    state.down = true;
  };
  const onMouseUp = () => {
    state.down = false;
  };

  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mouseup', onMouseUp);

  state.dispose = () => {
    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mousedown', onMouseDown);
    canvas.removeEventListener('mouseup', onMouseUp);
  };

  return state;
}
