/**
 * Page transitions are drawn by the ASCII field behind the page (ascii-field.tsx).
 * burst: the bright blob spreads out from where it is, sweeps the page away, then shrinks into the next one.
 * warp: the tunnel used for opening and closing a project.
 */
export type FieldEffect = "burst" | "warp";

export const FIELD_COVER = "field-cover";
export const FIELD_RELEASE = "field-release";
export const FIELD_MS: Record<FieldEffect, { cover: number; release: number }> = {
  burst: { cover: 640, release: 820 },
  warp: { cover: 800, release: 700 },
};

export function coverField(effect: FieldEffect) {
  window.dispatchEvent(new CustomEvent<FieldEffect>(FIELD_COVER, { detail: effect }));
}

/** A route change releases the field by itself; this is for a preview that stays on the page. */
export function releaseField() {
  window.dispatchEvent(new Event(FIELD_RELEASE));
}
