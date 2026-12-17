// pool.ts — a grow-only pool of scene objects, re-dealt every frame.
// begin() … next() for each thing to draw … end() hides whatever was not dealt.
import type * as THREE from "three";

export interface Pool<M extends THREE.Object3D> {
  begin(): void;
  next(): M;
  end(): void;
  clear(): void;
  readonly items: M[];
}

export function pool<M extends THREE.Object3D>(parent: THREE.Object3D, make: () => M): Pool<M> {
  const items: M[] = [];
  let used = 0;
  return {
    items,
    begin() { used = 0; },
    next() {
      let m = items[used];
      if (!m) {
        m = make();
        items.push(m);
        parent.add(m);
      }
      m.visible = true;
      used++;
      return m;
    },
    end() { for (let i = used; i < items.length; i++) items[i].visible = false; },
    clear() { for (const m of items) m.visible = false; used = 0; },
  };
}
