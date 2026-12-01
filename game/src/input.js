// Keyboard and mouse: pointer-lock look, WASD walking, shift to run, 1-3 to pick a block, mouse
// buttons to dig and place, R to restart, Escape to pause. The game loop reads one snapshot per frame.
export function createInput(canvas) {
  const held = new Set();
  const state = {
    forward: false,
    back: false,
    left: false,
    right: false,
    jump: false,
    sprint: false,
    dig: false,
    place: false,
    look: { dx: 0, dy: 0 },
    slot: -1,
    wheel: 0,
    confirm: false,
    pause: false,
    restart: false,
    locked: false,
  };

  function refresh() {
    state.forward = held.has('KeyW') || held.has('ArrowUp');
    state.back = held.has('KeyS') || held.has('ArrowDown');
    state.left = held.has('KeyA') || held.has('ArrowLeft');
    state.right = held.has('KeyD') || held.has('ArrowRight');
    state.jump = held.has('Space');
    state.sprint = held.has('ShiftLeft') || held.has('ShiftRight');
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (['Space', 'Tab', 'F1'].includes(event.code) || event.code.startsWith('Arrow')) event.preventDefault();
    held.add(event.code);
    refresh();
    if (event.code === 'Digit1') state.slot = 0;
    if (event.code === 'Digit2') state.slot = 1;
    if (event.code === 'Digit3') state.slot = 2;
    if (event.code === 'Enter') state.confirm = true;
    if (event.code === 'Escape') state.pause = true;
    if (event.code === 'KeyR') state.restart = true;
  });

  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    refresh();
  });

  window.addEventListener('blur', () => {
    held.clear();
    refresh();
    state.dig = false;
    state.place = false;
  });

  function updateMouseButtons(event) {
    state.dig = (event.buttons & 1) !== 0;
    state.place = (event.buttons & 2) !== 0;
  }

  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) state.confirm = true;
    updateMouseButtons(event);
    if (!state.locked && canvas.requestPointerLock) canvas.requestPointerLock();
  });

  window.addEventListener('mouseup', updateMouseButtons);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('contextmenu', (event) => {
    if (event.target === canvas) event.preventDefault();
  });

  document.addEventListener('pointerlockchange', () => {
    state.locked = document.pointerLockElement === canvas;
    if (!state.locked) {
      state.dig = false;
      state.place = false;
    }
  });

  window.addEventListener('mousemove', (event) => {
    if (!state.locked) return;
    state.look.dx += event.movementX || 0;
    state.look.dy += event.movementY || 0;
  });

  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      state.wheel = event.deltaY > 0 ? 1 : -1;
    },
    { passive: false },
  );

  return {
    read() {
      const snapshot = {
        forward: state.forward,
        back: state.back,
        left: state.left,
        right: state.right,
        jump: state.jump,
        sprint: state.sprint,
        dig: state.dig,
        place: state.place,
        look: { dx: state.look.dx, dy: state.look.dy },
        slot: state.slot,
        wheel: state.wheel,
        confirm: state.confirm,
        pause: state.pause,
        restart: state.restart,
        locked: state.locked,
      };
      state.look.dx = 0;
      state.look.dy = 0;
      state.slot = -1;
      state.wheel = 0;
      state.confirm = false;
      state.pause = false;
      state.restart = false;
      return snapshot;
    },
    state,
    requestLock() {
      if (!state.locked && canvas.requestPointerLock) canvas.requestPointerLock();
    },
  };
}

[executed on device: localhost (f7b66533-5ca1-446b-85d6-162bf7b58293)]