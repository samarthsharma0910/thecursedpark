import type * as THREE from 'three';

/** Lightweight no-op stats module (dev overlay and Backquote toggle removed). */
export function createStats(_renderer: THREE.WebGLRenderer, _scene: THREE.Scene) {
  return {
    begin() {},
    end() {},
    since: undefined as number | undefined,
  };
}
