'use strict';

// RAM presets use conservative upper bounds. They never change Windows, BIOS,
// process priority, video drivers or JVM compatibility arguments.
const os = require('node:os');
const MODES = Object.freeze(['custom', 'low', 'balanced', 'high']);

function targetMemoryMB({ totalRamMB, base = '', mode = 'custom', manualMB = 1024 }) {
  if (!MODES.includes(mode)) throw new Error('Profil de performanță necunoscut.');
  if (mode === 'custom') return manualMB;
  const total = Number.isFinite(totalRamMB) ? totalRamMB : 4096;
  const old = /^1\.(?:7|8|9)\./.test(base);
  let target;
  if (total <= 4608) {
    target = ({ low: old ? 768 : 1024, balanced: old ? 1024 : 1536, high: old ? 1536 : 2048 })[mode];
  } else if (total <= 8704) {
    target = ({ low: 1536, balanced: 3072, high: 4096 })[mode];
  } else if (total <= 17408) {
    target = ({ low: 2048, balanced: 4096, high: 6144 })[mode];
  } else {
    target = ({ low: 3072, balanced: 6144, high: 8192 })[mode];
  }
  // Leave space for Windows and background applications.
  const headroom = Math.max(512, total - (total <= 4608 ? 2048 : 2560));
  return Math.max(512, Math.min(target, Math.floor(headroom / 256) * 256));
}

function hardwareSnapshot(source = os) {
  const totalRamMB = Math.floor(source.totalmem() / 1048576);
  const freeRamMB = Math.max(0, Math.floor(source.freemem() / 1048576));
  const cpus = source.cpus() || [];
  return {
    totalRamMB,
    freeRamMB,
    usedRamMB: Math.max(0, totalRamMB - freeRamMB),
    cpuName: String(cpus[0]?.model || 'Procesor necunoscut').slice(0, 120),
    cpuThreads: cpus.length || 1
  };
}

module.exports = { MODES, targetMemoryMB, hardwareSnapshot };
