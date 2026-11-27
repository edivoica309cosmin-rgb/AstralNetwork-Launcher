'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { windowOptionsFor } = require('../src/main/window-layout');

for (const [width, height] of [[1920,1040],[1366,728],[1280,680],[1024,728],[800,560],[720,500],[560,410]]) {
  test(`fereastra încape pe monitor ${width}x${height} și nu este fullscreen`, () => {
    const w = windowOptionsFor({x:100, y:40, width, height});
    assert.ok(w.width < width && w.height < height);
    assert.ok(w.x >= 100 && w.y >= 40);
    assert.ok(w.x + w.width <= 100 + width);
    assert.ok(w.y + w.height <= 40 + height);
    assert.ok(w.minWidth <= w.width && w.minHeight <= w.height);
  });
}
