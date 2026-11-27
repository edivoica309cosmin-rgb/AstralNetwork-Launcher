'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Reuse the legacy directory: profile paths and encrypted login stay in place.
function chooseDataDirectory(appData, current) {
  const candidates = [current, path.join(appData, 'mythralcraft-launcher'), path.join(appData, 'MythralCraft Launcher')];
  return candidates.find(dir => fs.existsSync(path.join(dir, 'launcher-settings.json'))) || current;
}
module.exports = { chooseDataDirectory };
