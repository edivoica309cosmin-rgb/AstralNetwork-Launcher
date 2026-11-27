'use strict';
const { activityFor } = require('./discord-activity');

class AutoHide {
  constructor(getWindow) { this.getWindow = getWindow; this.hidden = false; }
  update(running, enabled) {
    const window = this.getWindow();
    if (!window || window.isDestroyed()) return;
    if (running && enabled && !this.hidden) { window.hide(); this.hidden = true; }
    if ((!running || !enabled) && this.hidden) {
      this.hidden = false;
      if (window.isMinimized()) window.restore();
      window.show(); window.focus();
    }
  }
}

class DiscordPresence {
  constructor({ createClient, report, interval = 15000,
    applicationId = require('./brand-config.json').discordApplicationId,
    assetKey = require('./brand-config.json').discordAssetKey || '' }) {
    this.createClient = createClient;
    this.applicationId = applicationId;
    this.assetKey = typeof assetKey === 'string' && /^[a-z0-9_-]{1,32}$/.test(assetKey) ? assetKey : '';
    this.report = report;
    this.client = null; this.clientId = ''; this.ready = false; this.connecting = false;
    this.enabled = false; this.running = false; this.started = Date.now();
    this.settings = {}; this.profile = null; this.assetUnavailable = false; this.buttonsUnavailable = false;
    this.last = ''; this.pendingClient = null; this.disposed = false;
    this.timer = setInterval(() => this.sync(), interval);
    this.timer.unref?.();
  }

  configure(settings, running, profile = null) {
    const enabled = !!settings?.discordPresence && !this.disposed;
    const oldEnabled = this.enabled;
    const oldId = this.clientId;
    if (oldId !== this.applicationId || !enabled) this.disconnect();
    if (running !== this.running) { this.started = Date.now(); this.last = ''; }
    this.running = !!running;
    this.profile = profile;
    const url = settings?.discordUrl || '';
    if (url !== this.settings.discordUrl) this.buttonsUnavailable = false;
    this.settings = { discordShowVersion: settings?.discordShowVersion !== false, discordUrl: url };
    this.clientId = this.applicationId;
    this.enabled = enabled;
    if (oldId !== this.clientId) this.assetUnavailable = false;
    if (!enabled) { if (oldEnabled || !this.disposed) this.report('Dezactivat'); return; }
    if (!/^\d{17,20}$/.test(this.clientId)) {
      this.report('Integrarea Discord va fi disponibilă după configurarea aplicației AstralNetwork de către dezvoltator.'); return;
    }
    this.sync();
  }

  sync() {
    if (!this.enabled || this.disposed || !/^\d{17,20}$/.test(this.clientId)) return;
    if (this.ready) { this.publish(); return; }
    if (this.connecting) return;
    let client;
    try { client = this.createClient(); }
    catch { this.report('Modulul Discord lipsește. Verifică instalarea launcherului.'); return; }
    this.client = client; this.connecting = true;
    const failed = () => {
      if (this.client !== client) return;
      this.disconnect();
      if (this.enabled) this.report('Discord desktop indisponibil. Reîncerc automat.');
    };
    client.on('error', failed);
    client.on('disconnected', failed);
    client.on('ready', () => {
      if (this.client !== client || !this.enabled || this.disposed) return;
      this.ready = true; this.connecting = false; this.last = '';
      this.report('Conectat la Discord'); this.publish();
    });
    this.report('Caut Discord desktop...');
    Promise.resolve().then(() => client.login({ clientId: this.clientId })).catch(failed);
  }

  refresh() { this.sync(); return this.status(); }
  status() { return { enabled: this.enabled, connected: this.ready, connecting: this.connecting }; }

  publish() {
    if (!this.ready || this.pendingClient === this.client || !this.enabled || this.disposed) return;
    const client = this.client;
    this.pendingClient = client;
    Promise.resolve().then(async () => {
      // Publish sequentially. A profile change during an async update must win.
      while (this.client === client && this.ready && this.enabled && !this.disposed) {
        const activity = activityFor({ running: this.running, profile: this.profile,
          settings: this.settings, start: this.started, assetKey: this.assetKey,
          imageEnabled: !this.assetUnavailable });
        if (this.buttonsUnavailable) delete activity.buttons;
        const key = JSON.stringify(activity);
        if (key === this.last) break;
        try {
          await client.setActivity(activity);
        } catch (error) {
          if (this.client !== client || !this.enabled) break;
          if (activity.largeImageKey && !this.assetUnavailable) {
            // Some publishers have not uploaded an asset yet: don't lose all presence.
            this.assetUnavailable = true;
            this.report('Conectat la Discord (fără imagine; verifică assetul în Developer Portal).');
            continue;
          }
          if (activity.buttons && !this.buttonsUnavailable) {
            this.buttonsUnavailable = true;
            this.report('Conectat la Discord (butonul comunității nu este acceptat).');
            continue;
          }
          this.report('Discord nu a acceptat activitatea. Reîncerc automat.');
          this.last = '';
          break;
        }
        if (this.client !== client) break;
        this.last = key;
        // If config changed while awaited, the loop immediately pushes the fresh activity.
      }
    }).catch(() => { if (this.client === client) this.report('Activitatea Discord nu a putut fi actualizată.'); })
      .finally(() => { if (this.pendingClient === client) this.pendingClient = null; });
  }

  disconnect() {
    const client = this.client;
    const wasReady = this.ready;
    this.client = null; this.ready = false; this.connecting = false; this.last = ''; this.pendingClient = null;
    if (!client) return;
    // Clear our presence when the user opts out. Do not block shutdown if IPC is broken.
    Promise.resolve().then(async () => {
      if (wasReady && typeof client.clearActivity === 'function') {
        try {
          await Promise.race([client.clearActivity(), new Promise(resolve => {
            const timer = setTimeout(resolve, 1200); timer.unref?.();
          })]);
        } catch { /* Discord may already be closed */ }
      }
    }).finally(() => Promise.resolve().then(() => client.destroy()).catch(() => {}));
  }
  dispose() { this.disposed = true; clearInterval(this.timer); this.enabled = false; this.disconnect(); }
}
module.exports = { AutoHide, DiscordPresence };
