export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  brake: boolean;
  honkHeld: boolean;
  consumeHonkPress: () => boolean;
  consumeCameraToggle: () => boolean;
  consumeMapToggle: () => boolean;
  consumeReset: () => boolean;
  setTouch: (
    control: 'forward' | 'backward' | 'left' | 'right' | 'brake' | 'honk',
    active: boolean,
  ) => void;
  destroy: () => void;
}

export function createInputController(): InputState {
  const keys = new Set<string>();
  const touch = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    brake: false,
    honk: false,
  };

  let honkPressed = false;
  let camTogglePressed = false;
  let mapTogglePressed = false;
  let resetPressed = false;

  const isTypingInInput = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (isTypingInInput(e.target)) return;
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (!e.repeat) {
      if (code === 'KeyH') honkPressed = true;
      if (code === 'KeyC') camTogglePressed = true;
      if (code === 'KeyM') mapTogglePressed = true;
      if (code === 'KeyR') resetPressed = true;
    }
    keys.add(code);
  };

  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
  };

  const onBlur = () => {
    keys.clear();
    touch.forward = false;
    touch.backward = false;
    touch.left = false;
    touch.right = false;
    touch.brake = false;
    touch.honk = false;
  };

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return {
    get forward() {
      return keys.has('KeyW') || keys.has('ArrowUp') || touch.forward;
    },
    get backward() {
      return keys.has('KeyS') || keys.has('ArrowDown') || touch.backward;
    },
    get left() {
      return keys.has('KeyA') || keys.has('ArrowLeft') || touch.left;
    },
    get right() {
      return keys.has('KeyD') || keys.has('ArrowRight') || touch.right;
    },
    get brake() {
      return keys.has('Space') || touch.brake;
    },
    get honkHeld() {
      return keys.has('KeyH') || touch.honk;
    },
    consumeHonkPress() {
      if (honkPressed) {
        honkPressed = false;
        return true;
      }
      return false;
    },
    consumeCameraToggle() {
      if (camTogglePressed) {
        camTogglePressed = false;
        return true;
      }
      return false;
    },
    consumeMapToggle() {
      if (mapTogglePressed) {
        mapTogglePressed = false;
        return true;
      }
      return false;
    },
    consumeReset() {
      if (resetPressed) {
        resetPressed = false;
        return true;
      }
      return false;
    },
    setTouch(control, active) {
      if (control === 'honk' && active && !touch.honk) {
        honkPressed = true;
      }
      touch[control] = active;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
