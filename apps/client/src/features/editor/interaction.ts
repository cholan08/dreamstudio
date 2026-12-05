/**
 * Pointer state shared by the 3D view's controls (outside React, read every frame):
 * while an item is dragged or a move handle is held, the camera must not move and the
 * click that ends the drag must not select anything.
 */
export const interaction = {
  /** The move / turn handle is being dragged. */
  gizmoDragging: false,
  /** The pointer is over a handle (Walk mode must not start looking around). */
  gizmoHover: false,
  /** An item is being dragged over the floor with the mouse. */
  itemDragging: false,
  /** Time the last drag ended (the click that follows is ignored). */
  dragEndedAt: 0,
};

export const isBusyDragging = () =>
  interaction.gizmoDragging ||
  interaction.itemDragging ||
  performance.now() - interaction.dragEndedAt < 250;

export function endDrag() {
  interaction.itemDragging = false;
  interaction.gizmoDragging = false;
  interaction.dragEndedAt = performance.now();
}
