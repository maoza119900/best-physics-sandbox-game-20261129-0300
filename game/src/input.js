// Mouse and keyboard, and the toolbar the pointer hits. The toolbar lives at the bottom
// of the 1280x720 field; these rectangles are the single source of truth for both the
// input hit-test here and the drawing in render.js.
import { FIELD, TOOL_KEYS, TOOLS } from './config.js';

export const ACTION_PAUSE = 1;
export const ACTION_CLEAR = 2;
export const ACTION_RESET = 4;
export const ACTION_TESTBALL = 8;
export const ACTION_CONFIRM = 16;

/** The toolbar's geometry: ten buttons in a row along the bottom of the field. */
export const TOOLBAR = {
  y: 656, height: 56, buttonWidth: 96, buttonHeight: 48, gap: 6,
};
TOOLBAR.x = (FIELD.width - (TOOLS.length * TOOLBAR.buttonWidth + (TOOLS.length - 1) * TOOLBAR.gap)) / 2;

/** The rectangle of one toolbar button, by tool index. */
export function toolRect(index) {
  return {
    x: TOOLBAR.x + index * (TOOLBAR.buttonWidth + TOOLBAR.gap),
    y: TOOLBAR.y + 4,
    width: TOOLBAR.buttonWidth,
    height: TOOLBAR.buttonHeight,
  };
}

/** Which tool, if any, the point (x, y) in field coordinates is over. */
export function toolAt(x, y) {
  for (let i = 0; i < TOOLS.length; i += 1) {
    const r = toolRect(i);
    if (x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height) return TOOLS[i];
  }
  return null;
}

/** The pointer state the game loop reads: position, buttons, and edge events. */
export function createInput(canvas) {
  const state = {
    x: FIELD.width / 2,
    y: FIELD.height / 2,
    down: false,
    pressed: false,
    released: false,
    tool: 'beam',
    actions: 0,
  };

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    const p = toField(event);
    state.x = p.x;
    state.y = p.y;
    state.down = true;
    state.pressed = true;
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toField(event);
    state.x = p.x;
    state.y = p.y;
  });
  canvas.addEventListener('pointerup', (event) => {
    const p = toField(event);
    state.x = p.x;
    state.y = p.y;
    state.down = false;
    state.released = true;
  });
  canvas.addEventListener('pointercancel', () => {
    state.down = false;
    state.released = true;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  document.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    for (const tool of TOOLS) {
      if (TOOL_KEYS[tool] === key) {
        state.tool = tool;
        return;
      }
    }
    if (key === ' ' || key === 'p') {
      state.actions |= ACTION_PAUSE;
      event.preventDefault();
    } else if (key === 'c') state.actions |= ACTION_CLEAR;
    else if (key === 'r') state.actions |= ACTION_RESET;
    else if (key === 'b') state.actions |= ACTION_TESTBALL;
    else if (key === 'enter') state.actions |= ACTION_CONFIRM;
  });

  return {
    state,
    /** The pointer's field position and button state; edges are consumed on read. */
    pointer() {
      const out = {
        x: state.x, y: state.y, down: state.down,
        pressed: state.pressed, released: state.released,
      };
      state.pressed = false;
      state.released = false;
      return out;
    },
    tool() {
      return state.tool;
    },
    setTool(tool) {
      state.tool = tool;
    },
    /** Keyboard actions since the last read, as a bitmask. */
    takeActions() {
      const out = state.actions;
      state.actions = 0;
      return out;
    },
  };
}
