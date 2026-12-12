// Keyboard and mouse intent for Akar Senja. This module only listens and
// translates: held keys become a movement vector, clicks become world
// coordinates, and one-shot keys become named actions the shell handles.

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

export function createInput(canvas, hooks) {
  const held = new Set();
  const state = {
    moveVec: { x: 0, y: 0 },
    sprint: false,
    mouse: { x: 0, y: 0, down: false },
  };

  const refreshVec = () => {
    state.moveVec.x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    state.moveVec.y = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
  };

  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  window.addEventListener('keydown', (e) => {
    const dir = KEYMAP[e.code];
    if (dir) { held.add(dir); refreshVec(); e.preventDefault(); return; }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { state.sprint = true; return; }
    if (e.repeat) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') hooks.onAction('start');
    else if (e.code === 'Space') { hooks.onAction('flare'); e.preventDefault(); }
    else if (e.code === 'KeyP' || e.code === 'Escape') hooks.onAction('pause');
    else if (e.code === 'KeyM') hooks.onAction('mute');
    else if (e.code === 'KeyR') hooks.onAction('restart');
    else if (e.code === 'KeyH') hooks.onAction('help');
  });

  window.addEventListener('keyup', (e) => {
    const dir = KEYMAP[e.code];
    if (dir) { held.delete(dir); refreshVec(); return; }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.sprint = false;
  });

  window.addEventListener('blur', () => {
    held.clear();
    state.sprint = false;
    refreshVec();
  });

  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e);
    state.mouse.x = p.x;
    state.mouse.y = p.y;
  });

  canvas.addEventListener('mousedown', (e) => {
    const p = toCanvas(e);
    state.mouse.x = p.x;
    state.mouse.y = p.y;
    state.mouse.down = true;
    hooks.onClick(p.x, p.y);
  });

  window.addEventListener('mouseup', () => { state.mouse.down = false; });

  canvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (!t) return;
    const p = toCanvas(t);
    hooks.onClick(p.x, p.y);
    e.preventDefault();
  }, { passive: false });

  return state;
}
