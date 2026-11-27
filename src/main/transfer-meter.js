'use strict';
// Bytes are counted from the response body, never estimated from installer stages.
function createTransferMeter({ name, total, report = () => {}, now = () => Date.now() }) {
  total = Number.isSafeInteger(total) && total > 0 ? total : null;
  let bytes = 0, lastBytes = 0, lastAt = now(), speed = null;
  function publish(done = false) {
    const at = now(), elapsed = at - lastAt;
    if (elapsed >= 350 || (done && elapsed > 0 && bytes > lastBytes)) {
      speed = (bytes - lastBytes) * 1000 / elapsed;
      lastBytes = bytes; lastAt = at;
    }
    const known = total !== null && bytes <= total;
    report({ name, bytes, total: known ? total : null, speed: done ? null : speed,
      eta: !done && known && speed > 0 ? (total - bytes) / speed : null, done });
  }
  publish();
  return { add(n) { bytes += n; if (now() - lastAt >= 350) publish(); }, finish() { publish(true); } };
}
module.exports = { createTransferMeter };
