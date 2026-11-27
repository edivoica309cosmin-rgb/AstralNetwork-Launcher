'use strict';

// Rich Presence must not expose Minecraft nicknames, account IDs, tokens or server IPs.
// The optional community button is added only for an explicitly configured Discord invite.
function inviteUrl(raw) {
  if (typeof raw !== 'string' || raw.length > 512) return '';
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || u.port) return '';
    const host = u.hostname.toLowerCase();
    const parts = u.pathname.split('/').filter(Boolean);
    const code = host === 'discord.gg' && parts.length === 1 ? parts[0]
      : (host === 'discord.com' || host === 'www.discord.com') && parts.length === 2 && parts[0] === 'invite' ? parts[1] : '';
    if (!/^[a-zA-Z0-9_-]{2,64}$/.test(code)) return '';
    return `https://discord.gg/${code}`;
  } catch { return ''; }
}

function profileTitle(profile) {
  if (!profile || typeof profile !== 'object') return '';
  // Show public version and loader, never a user-chosen profile name.
  const base = typeof profile.base === 'string' ? profile.base : '';
  if (!/^[a-zA-Z0-9._-]{1,42}$/.test(base)) return '';
  const loaders = {vanilla:'Vanilla',fabric:'Fabric',forge:'Forge',neoforge:'NeoForge',optifine:'OptiFine'};
  const loader = loaders[String(profile.loader || '').toLowerCase()] || 'Minecraft';
  return `Minecraft ${base} · ${loader}`.slice(0, 120);
}

function activityFor({ running = false, profile = null, settings = {}, start = Date.now(), assetKey = '', imageEnabled = true } = {}) {
  const details = running ? 'Joacă Minecraft' : 'În launcher';
  const title = settings.discordShowVersion !== false ? profileTitle(profile) : '';
  const activity = {
    details,
    state: title || 'AstralNetwork',
    startTimestamp: new Date(start),
    instance: false
  };
  if (imageEnabled && assetKey) {
    activity.largeImageKey = assetKey;
    activity.largeImageText = 'AstralNetwork Launcher';
  }
  const url = inviteUrl(settings.discordUrl);
  if (url) activity.buttons = [{label: 'Comunitatea AstralNetwork', url}];
  return activity;
}

module.exports = { inviteUrl, profileTitle, activityFor };
