'use strict';

/**
 * Start the launcher in a comfortably sized 16:9 window so the approved
 * desktop layout retains its proportions, while preserving a border around
 * the app and allowing users to resize it freely.
 */
function windowOptionsFor(workArea) {
  const area = {
    x: Number.isFinite(workArea?.x) ? workArea.x : 0,
    y: Number.isFinite(workArea?.y) ? workArea.y : 0,
    width: Math.max(320, Number(workArea?.width) || 1280),
    height: Math.max(300, Number(workArea?.height) || 800)
  };
  const marginX = area.width < 1000 ? 18 : 42;
  const marginY = area.height < 750 ? 18 : 38;
  const maxWidth = Math.min(1360, Math.max(300, area.width - marginX * 2));
  const maxHeight = Math.min(765, Math.max(260, area.height - marginY * 2));
  const width = Math.round(maxWidth);
  const height = Math.round(maxHeight);
  return {
    width,
    height,
    minWidth: Math.min(720, width),
    minHeight: Math.min(430, height),
    x: Math.round(area.x + (area.width - width) / 2),
    y: Math.round(area.y + (area.height - height) / 2)
  };
}

module.exports = { windowOptionsFor };
