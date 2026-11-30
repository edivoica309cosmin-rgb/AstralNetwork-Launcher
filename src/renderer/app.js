'use strict';

(() => {
  const backend = window.astral || null;
  const eclipse=window.AstralEclipse;
  const $ = id => document.getElementById(id);
  const state = {
    account: null, settings: {}, profiles: [], versions: [],
    selectedId: '', busy: false, running: false, page: 'home',
    optifineJar: '', logs: [], activeProfile: null, discordStatus: 'Dezactivat', refreshing: false, hardware: null, perfSuggestions: [], perfSuggestionProfile: '', skins: [], skinFocusId: '', catalog: { mods: {items:[],total:0,offset:0,loading:false}, textures:{items:[],total:0,offset:0,loading:false}, shaders:{items:[],total:0,offset:0,loading:false} }
  };
  const skinViewer = new window.AstralSkinViewer($('skin-canvas'),$('skin-spin'));
  const meterHistory={cpu:[],ram:[]};
  let updateBusy=false, meterBusy=false, checkedVersion='';
  const downloads = { active:null, history:[] };
  let progressHideTimer;
  let splashShown = false;
  let launchingGame = false;
  const osReducedMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches:false };
  function visualEffectsEnabled() {
    return state.settings.premiumEffects !== false && !state.settings.reduceMotion && !osReducedMotion.matches;
  }
  function toast(message, error = false) {
    eclipse.notice(message,error);
    const stack = $('toast');
    const el = document.createElement('article');
    el.className = `astral-notification${error ? ' error' : ''}`;
    el.setAttribute('role', error ? 'alert' : 'status');
    const badge = document.createElement('span');
    badge.className = 'astral-toast-badge';
    badge.textContent = error ? '!' : '✦';
    badge.setAttribute('aria-hidden', 'true');
    const content = document.createElement('span');
    content.className = 'astral-toast-content';
    const title = document.createElement('strong');
    title.textContent = error ? 'Astral · Atenție' : 'Astral · Notificare';
    const body = document.createElement('span');
    body.textContent = String(message);
    content.append(title, body);
    const dismiss = document.createElement('button');
    dismiss.className = 'astral-toast-close';
    dismiss.type = 'button';
    dismiss.setAttribute('aria-label', 'Închide notificarea');
    dismiss.textContent = '×';
    const timer = setTimeout(() => el.remove(), error ? 10000 : 5500);
    dismiss.addEventListener('click', () => { clearTimeout(timer); el.remove(); });
    el.append(badge, content, dismiss);
    stack.append(el);
    while (stack.children.length > 4) stack.firstElementChild.remove();
  }
  const operationNames = { install:'Instalare Minecraft', installJava:'Instalare Java', installContent:'Instalare conținut', launch:'Pregătire Minecraft' };
  function formatBytes(value) {
    if (!Number.isFinite(value) || value < 0) return '—';
    if (value < 1024) return `${Math.round(value)} B`;
    if (value < 1048576) return `${(value/1024).toFixed(1)} KB`;
    if (value < 1073741824) return `${(value/1048576).toFixed(1)} MB`;
    return `${(value/1073741824).toFixed(2)} GB`;
  }
  function formatEta(value) {
    if (!Number.isFinite(value) || value < 0) return '—';
    const seconds=Math.ceil(value);
    return seconds<60 ? `${seconds} s` : `${Math.floor(seconds/60)} min ${seconds%60} s`;
  }
  function renderDownloads() {
    const op=downloads.active;
    const t=op?.transfer;
    const known=!!t && Number.isFinite(t.total) && t.total>0 && t.bytes<=t.total;
    const percent=known ? Math.floor(t.bytes/t.total*100) : null;
    eclipse.transfer(op,percent);
    $('download-indicator').hidden=!op;
    $('download-center-open').classList.toggle('has-transfer',!!op);
    $('dc-state').textContent=op ? (t && !t.done ? 'Descărcare' : 'Procesare') : 'Inactiv';
    $('dc-speed').textContent=t && !t.done && Number.isFinite(t.speed) ? formatBytes(t.speed)+'/s' : '—';
    $('dc-eta').textContent=t && !t.done ? formatEta(t.eta) : '—';
    $('dc-label').textContent=op?.name || 'Nicio operație activă';
    $('dc-detail').textContent=op?.label || 'Instalează o versiune, Java sau un mod pentru a urmări progresul.';
    $('dc-percent').textContent=percent===null ? (op ? 'Pe etape' : '—') : percent+'%';
    $('dc-track').classList.toggle('indeterminate',!!op && percent===null);
    $('dc-fill').style.width=percent===null ? (op?'32%':'0%') : percent+'%';
    if (percent===null) $('dc-track').removeAttribute('aria-valuenow'); else $('dc-track').setAttribute('aria-valuenow',String(percent));
    $('dc-size').textContent=t ? formatBytes(t.bytes)+(known?' / '+formatBytes(t.total):'') : 'Dimensiune indisponibilă';
    $('dc-file').textContent=t?.name || (op?'Progres real pe etape':'Date în timp real');
    const history=$('dc-history');
    history.replaceChildren();
    if (!downloads.history.length) { const empty=document.createElement('p');empty.className='dc-empty';empty.textContent='Nicio activitate în această sesiune.';history.append(empty); }
    for (const entry of downloads.history) {
      const row=document.createElement('article');row.className='dc-history-row';
      const mark=document.createElement('span');mark.className=entry.error?'dc-result failed':'dc-result';mark.textContent=entry.error?'!':'✓';
      const copy=document.createElement('div');const title=document.createElement('strong');title.textContent=entry.name;
      const detail=document.createElement('small');detail.textContent=entry.error || 'Finalizat cu succes';copy.append(title,detail);
      const time=document.createElement('time');time.textContent=new Date(entry.ended).toLocaleTimeString('ro-RO',{hour:'2-digit',minute:'2-digit'});
      row.append(mark,copy,time);history.append(row);
    }
    $('dc-clear').disabled=!downloads.history.length;
  }
  function finishDownload(op,error) {
    if (downloads.active!==op) return;
    downloads.active=null;
    clearTimeout(progressHideTimer);
    $('progress-track').classList.remove('active','indeterminate');
    $('progress-text').textContent=error?'Operație întreruptă · vezi Descărcări':'Operație finalizată';
    downloads.history.unshift({name:op.name,error:error?String(error.message||error):'',ended:Date.now()});
    downloads.history=downloads.history.slice(0,30);
    renderDownloads();
  }
  function launchSplashOnce() {
    if (splashShown) return;
    splashShown = true;
    if (!visualEffectsEnabled()) return;
    const splash = $('astral-splash');
    splash.classList.add('is-visible');
    window.setTimeout(() => splash.classList.add('is-leaving'), 900);
    window.setTimeout(() => splash.classList.remove('is-visible', 'is-leaving'), 1260);
  }
  function setGameLaunchVisible(visible, text = '') {
    const overlay = $('astral-game-launch');
    overlay.classList.toggle('is-visible', visible);
    overlay.setAttribute('aria-hidden', String(!visible));
    if (text) $('astral-game-launch-text').textContent = text;
  }
  async function run(method, ...args) {
    if (!backend || typeof backend[method] !== 'function') throw new Error('Deschide aplicația cu Electron (npm start) pentru funcțiile de joc.');
    const op=operationNames[method] && !downloads.active ? {name:operationNames[method],label:'Se pregătește operația…',transfer:null} : null;
    if(op) { downloads.active=op;renderDownloads(); }
    try {
      const result = await backend[method](...args);
      if (!result || !result.ok) throw new Error(result?.error || 'Operația a eșuat.');
      if(op) finishDownload(op,null);
      return result.data;
    } catch(error) { if(op) finishDownload(op,error); throw error; }
  }
  async function task(callback) {
    try { return await callback(); }
    catch (error) { toast(error.message || String(error), true); return null; }
  }
  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  }
  function icon(name) { return `<svg><use href="#i-${name}"/></svg>`; }
  function switchPage(id) {
    if (!['home','versions','mods','textures','shaders','account','skins','servers','settings','performance','appearance'].includes(id)) return;
    const previousPage=state.page;
    state.page = id;
    eclipse.page(id);
    skinViewer.setVisible(id==='skins');
    document.querySelectorAll('.nav-item').forEach(b => { const active=b.dataset.page===id;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current'); });
    document.querySelectorAll('.page').forEach(page => page.classList.toggle('active', page.id === `page-${id}`));
    // Only the central panel scrolls. Each section opens at its top.
    const center = document.querySelector('.main-content');
    if (center) center.scrollTop = 0;
    if (id === 'mods') { refreshMods(); refreshCurseforgeStatus(); }
    if (id === 'textures') { refreshTextures(); refreshCurseforgeStatus(); }
    if (id === 'shaders') { refreshShaders(); if (['fabric','forge','neoforge','optifine'].includes(profileForPage('shaders')?.loader) && !state.catalog.shaders.items.length) searchCatalog('shaders'); }
    if (id === 'skins') task(refreshSkins);
    if (id === 'servers') refreshServer();
    if (id === 'settings') refreshJava();
    if (id === 'performance') { renderPerformance(); task(refreshPerformance); refreshMeter(); }
    if(previousPage!==id&&visualEffectsEnabled()){const active=$(`page-${id}`);active.classList.remove('studio-page-enter');void active.offsetWidth;active.classList.add('studio-page-enter');}
    if (id === 'appearance') renderAppearance();
    const middle = document.querySelector('.main-content');
    if (middle) middle.scrollTop = 0;
  }
  function updateInstallLoader() {
    const loader = $('install-loader').value;
    $('optifine-wrap').classList.toggle('hidden', loader !== 'optifine');
    $('custom-loader-wrap').classList.toggle('hidden', !['fabric', 'forge', 'neoforge'].includes(loader));
    $('loader-version').value = '';
    $('loader-version').placeholder = `${loader === 'forge' ? 'Build Forge (automat)' : loader === 'fabric' ? 'Versiune loader (automat)' : 'Versiune NeoForge (automat)'}`;
  }
  function renderVersions() {
    const selected = $('install-version').value;
    const versions = state.versions.filter(v => state.settings.showSnapshots || v.type === 'release');
    $('install-version').replaceChildren();
    if (!versions.length) {
      const opt = document.createElement('option'); opt.value = ''; opt.textContent = 'Nu sunt versiuni disponibile';
      $('install-version').add(opt);
      return;
    }
    const latest = document.createElement('optgroup'); latest.label = 'Versiuni Minecraft';
    versions.forEach(v => {
      const o = document.createElement('option');
      o.value = v.id; o.textContent = `${v.id}${v.type === 'snapshot' ? ' (Snapshot)' : ''}`;
      latest.appendChild(o);
    });
    $('install-version').appendChild(latest);
    if (versions.some(v => v.id === selected)) $('install-version').value = selected;
  }
  let lastSyncedProfile = null;
  function syncDiscordProfile() {
    if (!backend || state.selectedId === lastSyncedProfile) return;
    lastSyncedProfile = state.selectedId;
    run('discordSelectProfile', state.selectedId).catch(() => { lastSyncedProfile = null; });
  }
  function renderDiscord() {
    const configured = !!state.settings.discordPresence;
    $('discord-presence-status').textContent = configured ? (state.discordStatus || 'Caut Discord desktop...') : 'Dezactivat';
    $('discord-presence-dot').dataset.state = !configured ? 'off' : /Conectat la Discord/.test(state.discordStatus) ? 'online' : 'waiting';
    $('discord-preview-details').textContent = state.running ? 'Joacă Minecraft' : 'În launcher';
    const active = state.running ? (state.activeProfile || state.profiles.find(p => p.id === state.selectedId)) : state.profiles.find(p => p.id === state.selectedId);
    const version = active?.base && /^[a-z0-9._-]{1,42}$/i.test(active.base) && state.settings.discordShowVersion !== false
      ? `Minecraft ${active.base} · ${({vanilla:'Vanilla',fabric:'Fabric',forge:'Forge',neoforge:'NeoForge',optifine:'OptiFine'})[active.loader] || 'Minecraft'}`
      : 'AstralNetwork';
    $('discord-preview-state').textContent = version;
    const inviteOk = /^https:\/\/(?:discord\.gg\/[A-Za-z0-9_-]{2,64}|(?:www\.)?discord\.com\/invite\/[A-Za-z0-9_-]{2,64})\/?$/.test(state.settings.discordUrl || '');
    $('discord-community-info').textContent = inviteOk ? 'Invitație validă: butonul Comunitate este disponibil în Discord.' : 'Adaugă o invitație Discord (discord.gg/COD) în Servere pentru butonul comunității.';
    $('discord-open-community').disabled = !inviteOk;
    $('discord-refresh').disabled = !configured;
  }
  function renderProfiles() {
    const list = state.profiles;
    if (!list.some(p => p.id === state.selectedId)) state.selectedId = list[0]?.id || '';
    const current = list.find(p => p.id === state.selectedId);
    $('profile-count').textContent = `${list.length} profil${list.length === 1 ? '' : 'uri'}`;
    $('profile-list').innerHTML = list.length ? list.map(profile => `<div class="profile-card"><div class="profile-cube">${profile.loader === 'optifine' ? '✦' : 'M'}</div><div class="profile-info"><strong>${escapeHtml(profile.name)}</strong><span>${escapeHtml(profile.versionId)} · ${profile.installed ? 'Instalat' : 'Lipsesc fișiere'} · date separate pentru moduri</span></div><button class="btn btn-glass profile-play" data-profile="${escapeHtml(profile.id)}" ${profile.installed ? '' : 'disabled'}>${icon('play')} Joacă</button></div>`).join('') : '<div class="empty-state">Nu ai încă niciun profil. Alege o versiune și apasă „Instalează versiunea”.</div>';
    const selects = [$('quick-profile'), $('mods-profile'), $('textures-profile'), $('shaders-profile')];
    selects.forEach(select => {
      const old = select.value;
      select.replaceChildren();
      if (!list.length) { select.add(new Option('Niciun profil instalat', '')); return; }
      list.forEach(p => select.add(new Option(p.name, p.id)));
      select.value = select.id === 'quick-profile' ? state.selectedId : (list.find(p => p.id === old) ? old : state.selectedId);
    });
    $('quick-loader').textContent = current ? `${current.loader === 'vanilla' ? 'Vanilla · fără moduri' : `${current.loader[0].toUpperCase()}${current.loader.slice(1)} · profil independent`}` : 'Instalează o versiune pentru a începe';
    $('status-minecraft').className = 'status-icon ' + (list.some(p => p.installed) ? 'good' : 'warn');
    $('status-minecraft').textContent = list.some(p => p.installed) ? '✓' : '!';
    $('status-minecraft-text').textContent = list.some(p => p.installed) ? 'Instalat' : 'Neinstalat';
    renderPlayButtons(current);
    $('install-button').disabled = state.busy;
    $('install-button').innerHTML = `${icon('download')} ${state.busy ? 'Se instalează...' : 'Instalează versiunea'}`;

    syncDiscordProfile();
    renderDiscord();
  }
  function renderPlayButtons(current=state.profiles.find(p=>p.id===state.selectedId)) {
    const mode=state.running?'running':launchingGame?'launching':state.busy?'busy':current?.installed?'ready':'missing';
    eclipse.profile(current,mode);
    const labels={running:'În joc',launching:'Pornire…',busy:'Se pregătește…',ready:'Joacă Minecraft',missing:'Instalează un profil'};
    const play=$('play-button'),hero=$('hero-launch');
    for(const button of [play,hero]) {button.dataset.playState=mode;button.setAttribute('aria-busy',String(mode==='launching'||mode==='busy'));}
    play.disabled=mode!=='ready' && mode!=='missing';
    hero.disabled=state.busy||state.running||launchingGame;
    $('promo-join').disabled=hero.disabled;
    play.innerHTML=`${icon(mode==='running'?'check':mode==='missing'?'download':'play')} <span>${labels[mode]}</span>`;
    hero.innerHTML=`${icon(mode==='running'?'check':'play')} <span>${mode==='running'?'Minecraft pornit':mode==='launching'?'Pornire…':mode==='busy'?'Se pregătește…':'Joacă pe AstralNetwork'}</span>`;
  }
  function renderAccount() {
    const account = state.account;
    $('rail-account-name').textContent = account?.name || 'Neconectat';
    $('rail-account-type').textContent = account ? (account.type === 'Offline' ? '● Offline · nickname' : 'Premium') : 'Conectează contul';
    $('rail-account').dataset.accountType = account?.type || 'none';
    $('rail-avatar').textContent = account?.name?.slice(0, 1).toUpperCase() || '?';
    $('account-avatar').textContent = account?.name?.slice(0, 1).toUpperCase() || '?';
    $('account-title').textContent = account ? `Profil activ: ${account.name}` : 'Alege cum te conectezi';
    $('account-description').textContent = account ? (account.type === 'Offline' ? 'Nickname offline activ. Disponibil pentru Singleplayer și servere compatibile offline.' : 'Cont Microsoft conectat. Poți intra și pe servere online-mode.') : 'Poți folosi un nickname offline sau un cont Microsoft care deține jocul.';
    $('offline-name').value = state.settings.offlineName || $('offline-name').value || '';
    $('account-logout').classList.toggle('hidden', !account);
  }
  function updateRamLabel() {
    const value = Number($('settings-ram').value);
    $('settings-ram-value').textContent = `${(value / 1024).toFixed(value % 1024 ? 2 : 1)} GB`;
    $('settings-ram').setAttribute('aria-valuetext', `${value} MB`);
  }
  async function savePreference(key, value, control) {
    const previous = state.settings[key];
    if (control) control.disabled = true;
    try {
      state.settings = await run('saveSettings', { [key]: value });
      toast('Preferință salvată.');
    } catch (err) {
      if (control?.type === 'checkbox') control.checked = !!previous;
      if (control?.type === 'range') { control.value = previous ?? 1024; updateRamLabel(); }
      toast(err.message, true);
    } finally { if (control) control.disabled = false; }
  }
  function renderSettings() {
    const s = state.settings;
    const maxRam = state.totalRamMB ? Math.max(512, Math.min(32768, Math.floor((state.totalRamMB - 1024) / 256) * 256)) : 32768;
    $('settings-ram').max = String(Math.max(maxRam, s.ramMB || 1024));
    $('settings-ram').value = s.ramMB ?? 1024;
    updateRamLabel();
    $('settings-auto-hide').checked = !!s.autoHideLauncher;
    $('settings-discord-presence').checked = !!s.discordPresence;
    $('settings-discord-version').checked = s.discordShowVersion !== false;
    renderDiscord();
    $('settings-java').value = s.javaPath || '';
    $('settings-width').value = s.width || 1280;
    $('settings-height').value = s.height || 720;
    $('settings-fullscreen').checked = !!s.fullscreen;
    $('settings-snapshots').checked = !!s.showSnapshots;
    $('server-host').value = s.serverHost || '';
    $('server-port').value = s.serverPort || 25565;
    $('discord-url').value = s.discordUrl || '';
    $('promo-status').textContent = s.serverHost ? `Server: ${s.serverHost}` : 'Configurează adresa serverului';
  }
  function applyAppearance() {
    const theme = ['astral','nebula','midnight'].includes(state.settings.theme) ? state.settings.theme : 'astral';
    document.body.dataset.theme = theme;
    document.body.dataset.accent = state.settings.accentStyle || 'theme';
    document.body.dataset.background = state.settings.backgroundStyle || 'nebula';
    document.body.dataset.speed = state.settings.motionSpeed || 'normal';
    document.body.style.setProperty('--studio-opacity', String(state.settings.panelOpacity ?? 90)+'%');
    skinViewer.setMotion(visualEffectsEnabled());
    const reduce = !!state.settings.reduceMotion || osReducedMotion.matches;
    document.body.classList.toggle('premium-fx', visualEffectsEnabled());
    document.body.classList.toggle('ambient-on', state.settings.animatedBackground !== false && visualEffectsEnabled());
    document.body.classList.toggle('reduce-motion', reduce);
  }
  function renderAppearance() {
    applyAppearance();
    eclipse.preferences(state.settings);
    const theme = document.body.dataset.theme;
    document.querySelectorAll('.theme-choice').forEach(button => {
      const selected = button.dataset.theme === theme;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    $('theme-active-label').textContent = ({ astral:'ASTRAL ORIGINAL', nebula:'NEBULA PULSE', midnight:'MIDNIGHT' })[theme];
    $('appearance-premium-effects').checked = state.settings.premiumEffects !== false;
    $('appearance-ambient').checked = state.settings.animatedBackground !== false;
    $('appearance-reduced-motion').checked = !!state.settings.reduceMotion;
    $('studio-accent').value=state.settings.accentStyle||'theme';
    $('studio-background').value=state.settings.backgroundStyle||'nebula';
    $('studio-motion').value=state.settings.motionSpeed||'normal';
    $('studio-opacity').value=state.settings.panelOpacity??90;
    $('studio-opacity-value').textContent=$('studio-opacity').value+'%';
    $('update-auto').checked=!!state.settings.updateCheckOnStart;
  }
  function renderPerformance() {
    const modes = ['low','balanced','high','custom'];
    const mode = modes.includes(state.settings.performanceMode) ? state.settings.performanceMode : 'custom';
    document.querySelectorAll('.perf-mode').forEach(button => {
      const selected = button.dataset.mode === mode;
      button.classList.toggle('selected', selected);
      button.classList.toggle('recommended', button.dataset.mode === (state.hardware?.recommendedMode || 'balanced'));
      button.setAttribute('aria-pressed', String(selected));
    });
    const list = state.profiles;
    const select = $('performance-profile');
    const old = select.value;
    select.replaceChildren();
    if (!list.length) select.add(new Option('Instalează un profil Minecraft', ''));
    else list.forEach(profile => select.add(new Option(`${profile.name} · ${profile.loader}`, profile.id)));
    select.value = list.some(p => p.id === old) ? old : state.selectedId;
    const hw = state.hardware;
    if (hw) {
      const gb = mb => `${(mb / 1024).toFixed(1)} GB`;
      $('perf-total-ram').textContent = gb(hw.totalRamMB);
      $('perf-free-ram').textContent = gb(hw.freeRamMB);
      $('perf-cpu-threads').textContent = String(hw.cpuThreads);
      $('perf-cpu-model').textContent = hw.cpuName;
      $('perf-cpu-model').title = hw.cpuName;
      $('perf-device-title').textContent = `${hw.cpuThreads} fire CPU · ${gb(hw.totalRamMB)} RAM`;
      $('perf-game-ram').textContent = gb(hw.effectiveMemoryMB);
      $('perf-game-ram-fill').style.width = `${Math.max(2, Math.min(100, hw.effectiveMemoryMB / hw.totalRamMB * 100))}%`;
      const selected = list.find(p => p.id === select.value);
      const capNote = mode === 'custom' ? 'Setările manuale sunt active.' :
        `Profil ${mode.toUpperCase()} activ. Se aplică la următoarea pornire Minecraft.`;
      $('perf-advice').textContent = `${selected ? `${selected.base} · ` : ''}${capNote} ${hw.note}`;
      $('perf-device-subtitle').textContent = `RAM liberă în Windows: ${gb(hw.freeRamMB)} · memorie alocată Minecraft calculată independent.`;
    }
  }
  async function refreshPerformance() {
    if (!backend || state.page !== 'performance') return;
    const selected = state.profiles.find(p => p.id === $('performance-profile').value);
    try {
      state.hardware = await run('performanceInfo', { base: selected?.base || '' });
      if (state.page === 'performance') {
        // Do not rebuild the profile picker during an active user selection.
        const hw = state.hardware;
        const gb = mb => `${(mb / 1024).toFixed(1)} GB`;
        $('perf-total-ram').textContent = gb(hw.totalRamMB);
        $('perf-free-ram').textContent = gb(hw.freeRamMB);
        $('perf-cpu-threads').textContent = String(hw.cpuThreads);
        $('perf-cpu-model').textContent = hw.cpuName;
        $('perf-cpu-model').title = hw.cpuName;
        $('perf-device-title').textContent = `${hw.cpuThreads} fire CPU · ${gb(hw.totalRamMB)} RAM`;
        $('perf-game-ram').textContent = gb(hw.effectiveMemoryMB);
        $('perf-game-ram-fill').style.width = `${Math.max(2, Math.min(100, hw.effectiveMemoryMB / hw.totalRamMB * 100))}%`;
        const mode = state.settings.performanceMode || 'custom';
        document.querySelectorAll('.perf-mode').forEach(button => button.classList.toggle('recommended', button.dataset.mode === hw.recommendedMode));
        $('perf-advice').textContent = `${selected ? `${selected.base} · ` : ''}${mode === 'custom' ? 'Alocare manuală din Setări.' : `Preset ${mode.toUpperCase()} activ, la următoarea pornire.`} ${hw.note}`;
        $('perf-device-subtitle').textContent = `RAM disponibilă în Windows: ${gb(hw.freeRamMB)} · actualizare la 6 secunde.`;
      }
    } catch (err) { $('perf-device-subtitle').textContent = 'Nu pot citi resursele: ' + err.message; }
  }
  async function findPerformanceMods() {
    const profile = state.profiles.find(p => p.id === $('performance-profile').value);
    if (!profile) return toast('Alege mai întâi un profil Minecraft.', true);
    if (!['fabric','forge','neoforge'].includes(profile.loader)) {
      $('perf-mod-results').innerHTML = '<div class="empty-state">Modurile de optimizare necesită un profil Fabric / Forge / NeoForge. Vanilla nu încarcă moduri.</div>';
      return;
    }
    const candidates = profile.loader === 'fabric' ? ['Sodium','Lithium','FerriteCore'] : ['Embeddium','FerriteCore'];
    const button = $('perf-find-mods'); button.disabled = true;
    $('perf-mod-results').innerHTML = '<div class="empty-state">Verific proiectele Modrinth pentru Minecraft ' + escapeHtml(profile.base) + ' / ' + escapeHtml(profile.loader) + '...</div>';
    state.perfSuggestions = [];
    state.perfSuggestionProfile = profile.id;
    try {
      // Results are searched using the same version+loader filters as the Mods page.
      const results = await Promise.all(candidates.map(async name => {
        try {
          const response = await run('searchContent', { source:'modrinth', kind:'mod', profileId:profile.id, query:name, offset:0 });
          const exact = (response.items || []).find(item => String(item.title || '').toLowerCase() === name.toLowerCase());
          return { name, item:exact || null, error:'' };
        } catch (error) { return { name, item:null, error:error.message }; }
      }));
      if ($('performance-profile').value !== profile.id) return;
      state.perfSuggestions = results;
      $('perf-mod-results').innerHTML = results.map((entry, index) => `<article class="perf-mod-card"><div class="perf-mod-mark">${icon('puzzle')}</div><div><strong>${escapeHtml(entry.name)}</strong><p>${entry.item ? 'Compatibil cu ' + escapeHtml(profile.base) + ' / ' + escapeHtml(profile.loader) : escapeHtml(entry.error || 'Fără versiune confirmată pentru acest profil.')} </p></div><button class="btn ${entry.item ? 'btn-outline' : 'btn-glass'} perf-install-mod" data-index="${index}" ${entry.item ? '' : 'disabled'}>${entry.item ? 'Instalează' : 'Indisponibil'}</button></article>`).join('');
    } finally { button.disabled = false; }
  }
  function renderSkinList() {
    const list = $('skins-list');
    const skins = state.skins;
    if (!skins.length) {
      list.innerHTML = '<div class="empty-state">Nu ai niciun skin. Importă un PNG de 64×64 pixeli.</div>';
    } else {
      list.innerHTML = skins.map(s => `<div class="skin-item ${s.id === state.skinFocusId ? 'active' : ''}" data-skin="${escapeHtml(s.id)}" role="button" tabindex="0" aria-label="Previzualizează ${escapeHtml(s.name)}"><div class="skin-item-icon">◈</div><div class="skin-item-name"><strong>${escapeHtml(s.name)}</strong><small>${s.variant === 'slim' ? 'Slim / Alex' : 'Classic / Steve'}${s.id === state.settings.selectedSkinId ? ' · Salvat' : ''}</small></div><button class="skin-delete" title="Șterge skin-ul" data-remove-skin="${escapeHtml(s.id)}">×</button></div>`).join('');
    }
    $('skin-choose').disabled = !state.skinFocusId;
    $('skin-upload').disabled = !state.skinFocusId || state.account?.type !== 'Microsoft' || state.busy;
    const local = state.account?.type === 'Offline';
    $('skin-local-panel').hidden = !local;
    const select = $('skin-local-profile'), prior = select.value;
    const compatible = state.profiles.filter(p => ['fabric','forge','neoforge'].includes(p.loader));
    select.innerHTML = compatible.length ? compatible.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('') : '<option value="">Instalează un profil compatibil</option>';
    if (compatible.some(p=>p.id===prior)) select.value=prior;
    else if (compatible.some(p=>p.id===state.selectedId)) select.value=state.selectedId;
    $('skin-local-apply').disabled = !local || !state.skinFocusId || !select.value || state.busy || !!state.activeProfile;

  }
  function paintSkin(dataUrl, model) { skinViewer.load(dataUrl,model); }
  async function focusSkin(id) {
    if (!id) return;
    const skin = await run('skinPreview', id);
    state.skinFocusId = id;
    $('skin-selected-title').textContent = skin.name;
    $('skin-selected-variant').textContent = `${skin.variant === 'slim' ? 'Model Alex · Slim' : 'Model Steve · Classic'} · ${state.settings.selectedSkinId === id ? 'selectat în bibliotecă' : 'previzualizare'}`;
    paintSkin(skin.dataUrl, skin.variant);
    renderSkinList();
  }
  async function refreshSkins() {
    if (!backend) { renderSkinList(); return; }
    state.skins = await run('skins');
    const desired = state.skins.some(x => x.id === state.skinFocusId) ? state.skinFocusId :
      (state.skins.find(x => x.id === state.settings.selectedSkinId)?.id || state.skins[0]?.id || '');
    if (!desired) {
      state.skinFocusId = '';
      paintSkin(null);
      $('skin-selected-title').textContent = 'Niciun skin selectat';
      $('skin-selected-variant').textContent = 'Importă o imagine Minecraft PNG pentru previzualizare.';
      renderSkinList();
    } else await focusSkin(desired);
  }
  function renderLogs() {
    $('console-output').textContent = state.logs.length ? state.logs.slice(-90).join('\n') : 'Launcher pregătit.';
    $('console-output').scrollTop = $('console-output').scrollHeight;
  }
  function render() { renderAccount(); renderProfiles(); renderSettings(); renderVersions(); renderLogs(); renderAppearance(); renderPerformance(); if (state.page === 'skins') renderSkinList(); }
  function applyRemote(remote) {
    if (!remote) return;
    if (remote.totalRamMB) state.totalRamMB = remote.totalRamMB;
    if (remote.discordStatus) state.discordStatus = remote.discordStatus;
    const previous = state.selectedId;
    Object.assign(state, {
      settings: remote.settings || {},
      profiles: remote.profiles || [], account: remote.account || null,
      busy: Boolean(remote.busy), running: Boolean(remote.running), activeProfile: remote.activeProfile || null,
      optifineJar: remote.optifineJar || state.optifineJar,
      logs: remote.logs || state.logs
    });
    state.selectedId = previous || state.profiles[0]?.id || '';
    render();
  }
  async function updateState() { applyRemote(await run('state')); }
  async function loadVersions() {
    $('refresh-versions').disabled = true;
    try {
      state.versions = await run('versions');
      renderVersions();
    } catch (error) {
      $('install-version').replaceChildren(new Option('Internet / manifest indisponibil', ''));
      toast('Versiunile nu au putut fi încărcate: ' + error.message, true);
    } finally { $('refresh-versions').disabled = false; }
  }
  function progress(data) {
    if (!data) return;
    if(data.transfer) {
      if(downloads.active) {downloads.active.transfer=data.transfer;renderDownloads();}
      return;
    }
    if(typeof data.label!=='string') return;
    if(downloads.active) {
      downloads.active.label=data.label;
      if(downloads.active.transfer?.done) downloads.active.transfer=null;
      renderDownloads();
    }
    clearTimeout(progressHideTimer);
    const track=$('progress-track');track.classList.add('active');
    const pct=data.percent;
    const determinate=Number.isFinite(pct)&&pct>=0;
    track.classList.toggle('indeterminate',!determinate);
    $('progress-fill').style.width=determinate?`${Math.max(0,Math.min(100,pct))}%`:'30%';
    $('progress-text').textContent=data.label;
    if(launchingGame) $('astral-game-launch-text').textContent=data.label;
    if (/^Java \d+[: ]|^Descarc Java |^Consult Eclipse Temurin /i.test(data.label)) $('java-install-status').textContent = data.label;
    if (pct === 100) progressHideTimer=setTimeout(() => track.classList.remove('active','indeterminate'),1800);
  }
  function showInstallError(message) {
    $('install-error-details').textContent = message;
    $('install-error-panel').classList.remove('hidden');
    $('install-error-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  async function startInstall() {
    const version = $('install-version').value;
    if (!version) return toast('Alege o versiune de Minecraft.', true);
    const loader = $('install-loader').value;
    const loaderVersion = $('loader-version').value.trim();
    try {
      $('install-error-panel').classList.add('hidden');
      $('install-button').disabled = true;
      $('install-button').textContent = 'Se instalează...';
      const created = await run('install', { version, loader, loaderVersion });
      toast(`${created.name} instalat cu succes!`);
      state.selectedId = created.id;
      await updateState();
      switchPage('home');
    } catch (error) {
      showInstallError(`${version} · ${loader}\n${error.message}`);
      toast('Instalarea a eșuat. Vezi detaliile din pagina Versiuni.', true);
    }
    finally {
      $('install-button').disabled = false;
      $('install-button').innerHTML = `${icon('download')} Instalează versiunea`;
      await task(updateState);
    }
  }
  async function startGame(connect = false, id = state.selectedId) {
    if (launchingGame) return;
    if (!id) { switchPage('versions'); toast('Mai întâi instalează un profil Minecraft.'); return; }
    if (!state.account) { switchPage('account'); toast('Introdu un nickname offline sau conectează contul Microsoft.', true); return; }
    launchingGame = true;
    renderPlayButtons();
    const profile = state.profiles.find(item => item.id === id);
    setGameLaunchVisible(true, `Se inițializează ${profile?.name || 'profilul Minecraft'}...`);
    try {
      const response = await run('launch', { id, connect });
      if (response) toast(`Minecraft ${response.profile} a pornit!`);
    } catch (error) {
      toast(`Minecraft nu a pornit: ${error.message}`, true);
    } finally {
      setGameLaunchVisible(false);
      launchingGame = false;
      renderPlayButtons();
      await task(updateState);
    }
  }
  async function refreshJava() {
    $('java-result').textContent = 'Detectez Java...';
    try {
      const status = await run('javaStatus');
      $('status-java').className = 'status-icon ' + (status.ok ? 'good' : 'warn');
      $('status-java').textContent = status.ok ? '✓' : '!';
      $('status-java-text').textContent = status.ok ? 'Configurat' : 'La nevoie';
      $('java-quick-note').textContent = status.ok ? `Java ${status.java.major} disponibil` : 'Java se instalează la instalarea Minecraft';
      $('java-result').textContent = status.ok ? `${status.java.label} · ${status.java.path}` : status.message;
    } catch (err) { $('status-java').className = 'status-icon warn'; $('status-java').textContent = '!'; $('status-java-text').textContent = 'Eroare'; $('java-quick-note').textContent = 'Verifică Java în Setări'; $('java-result').textContent = err.message; }
  }
  async function refreshServer() {
    const el = $('server-result');
    el.textContent = 'Verific accesibilitatea...';
    try {
      const s = await run('serverStatus');
      el.textContent = !s.configured ? 'Configurează întâi un domeniu sau IP pentru server.' : s.online ? 'Port TCP accesibil. Acest test nu confirmă disponibilitatea protocolului Minecraft.' : 'Port inaccesibil sau server oprit.';
      $('promo-status').textContent = !s.configured ? 'Configurează adresa serverului' : s.online ? `● ${state.settings.serverHost} · accesibil` : `● ${state.settings.serverHost} · neverificat/offline`;
      $('promo-status').classList.toggle('online', s.online);
    } catch(err) { el.textContent = err.message; }
  }
  async function refreshMods() {
    const id = $('mods-profile').value;
    if (!id) { $('mods-list').innerHTML = '<div class="empty-state">Instalează un profil Fabric/Forge/NeoForge.</div>'; return; }
    try {
      const files = await run('mods', id);
      $('mods-list').innerHTML = files.length ? files.map(name => `<div class="file-row"><span>${icon('puzzle')} ${escapeHtml(name)}</span><button class="remove-mod" data-file="${escapeHtml(name)}">Elimină</button></div>`).join('') : '<div class="empty-state">Nu există încă moduri .jar în acest profil.</div>';
    } catch(err) { $('mods-list').textContent = err.message; }
  }
  function bind(id, event, callback) { $(id).addEventListener(event, callback); }
  async function refreshTextures() {
    const id = $('textures-profile').value;
    if (!id) { $('textures-list').innerHTML = '<div class="empty-state">Instalează un profil Minecraft pentru texturi.</div>'; return; }
    try {
      const files = await run('textures', id);
      $('textures-list').innerHTML = files.length ? files.map(name => `<div class="file-row"><span>${icon('image')} ${escapeHtml(name)}</span><button class="remove-texture" data-file="${escapeHtml(name)}">Elimină</button></div>`).join('') : '<div class="empty-state">Nu există încă pachete .zip în acest profil.</div>';
    } catch(error) { $('textures-list').textContent = error.message; }
  }
  async function refreshShaders() {
    const id=$('shaders-profile').value;
    if(!id){$('shaders-list').innerHTML='<div class="empty-state">Instalează un profil Minecraft compatibil.</div>';return;}
    try {
      const files=await run('shaders',id);
      if ($('shaders-profile').value !== id) return;
      $('shaders-list').innerHTML=files.length ? files.map(name=>`<div class="file-row"><span>${icon('shader')} ${escapeHtml(name)}</span><button class="remove-shader" data-file="${escapeHtml(name)}">Elimină</button></div>`).join('') : '<div class="empty-state">Nu există încă shadere în profil.</div>';
    }catch(error){$('shaders-list').textContent=error.message;}
  }
  bind('shaders-profile','change',()=>{refreshShaders();searchCatalog('shaders');});
  bind('open-shaders','click',()=>{const id=$('shaders-profile').value;if(id)task(()=>run('openShaders',id));});
  bind('shaders-list','click',async event=>{const b=event.target.closest('.remove-shader');if(!b||!window.confirm(`Elimini ${b.dataset.file} din profil?`))return;await task(()=>run('removeShader',$('shaders-profile').value,b.dataset.file));await refreshShaders();});
  async function refreshCurseforgeStatus() {
    if (!backend) return;
    try {
      const status = await run('curseforgeStatus');
      for (const page of ['mods','textures']) {
        $(page+'-cf-status').textContent = status.configured ? '✓ Cheia API este configurată și stocată criptat. Accesul se verifică la prima căutare.' : '○ Nu există cheie API. Folosește Modrinth sau configurează o cheie aprobată.';
      }
    } catch(error) { $('mods-cf-status').textContent = error.message; $('textures-cf-status').textContent = error.message; }
  }
  function profileForPage(page) {
    return state.profiles.find(p => p.id === $(page+'-profile').value);
  }
  async function searchCatalog(page, more = false) {
    const bucket = state.catalog[page];
    if (bucket.loading) return;
    const profile = profileForPage(page);
    if (!profile) return toast('Instalează și selectează mai întâi un profil Minecraft.', true);
    if (page === 'mods' && !['forge','fabric','neoforge'].includes(profile.loader)) return toast('Modurile necesită un profil Fabric, Forge sau NeoForge.', true);
    if (page === 'shaders' && !['fabric','forge','neoforge','optifine'].includes(profile.loader)) return toast('Alege un profil cu suport pentru shadere (Iris / OptiFine).',true);
    const source = $(page+'-source').value;
    const query = $(page+'-query').value.trim();
    more = more && bucket.profileId===profile.id && bucket.source===source && bucket.query===query;
    const offset = more ? bucket.items.length : 0;
    bucket.loading = true;
    $(page+'-search').disabled = true;
    $(page+'-more').disabled = true;
    $(page+'-catalog-note').textContent = `Caut pe ${source === 'modrinth' ? 'Modrinth' : 'CurseForge'} pentru Minecraft ${profile.base}${page === 'mods' ? ' / '+profile.loader : ''}...`;
    try {
      const result = await run('searchContent', {source,kind:page === 'mods'?'mod':page === 'shaders'?'shader':'resourcepack',profileId:profile.id,query,offset});
      if (state.catalog[page] !== bucket || profileForPage(page)?.id !== profile.id || $(page+'-source').value !== source || $(page+'-query').value.trim() !== query) return;
      bucket.items = more ? bucket.items.concat(result.items) : result.items;
      bucket.total = result.total;
      bucket.profileId = profile.id; bucket.source=source; bucket.query=query;
      renderCatalog(page);
    } catch(error) {
      if (!more) { bucket.items=[]; bucket.total=0; renderCatalog(page); }
      $(page+'-catalog-note').textContent = '✕ ' + error.message;
      toast(error.message, true);
    } finally { bucket.loading=false; $(page+'-search').disabled=false; $(page+'-more').disabled=false; }
  }
  function renderCatalog(page) {
    const bucket=state.catalog[page];
    $(page+'-more').classList.toggle('hidden', !bucket.items.length || bucket.items.length >= bucket.total);
    $(page+'-catalog-note').textContent = bucket.items.length ? `${bucket.items.length} din ${bucket.total} proiecte pentru profilul selectat.` : 'Niciun proiect compatibil găsit. Încearcă alt cuvânt sau alt profil.';
    $(page+'-results').innerHTML = bucket.items.length ? bucket.items.map((item,i) => `<article class="catalog-card"><div class="catalog-card-icon">${icon(page==='mods'?'puzzle':page==='shaders'?'shader':'image')}</div><div class="catalog-card-info"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.author || 'Autor necunoscut')} · ${Number(item.downloads || 0).toLocaleString('ro-RO')} descărcări</span><p>${escapeHtml(item.description || '')}</p></div><div class="catalog-card-actions"><button class="btn btn-primary catalog-install" data-index="${i}">${icon('download')} Instalează</button><button class="tiny-link catalog-official" data-index="${i}">Pagina oficială</button></div></article>`).join('') : '<div class="empty-state">Nu sunt rezultate pentru selecția actuală.</div>';
    // Assign URLs through DOM properties, not interpolated HTML. The fallback stays visible on error.
    $(page+'-results').querySelectorAll('.catalog-card-icon').forEach((slot,i)=>{
      const item=bucket.items[i];
      if(!item?.iconUrl)return;
      let url;try{url=new URL(item.iconUrl);}catch{return;}
      const hosts=item.source==='modrinth'?['cdn.modrinth.com']:['media.forgecdn.net','mediafilez.forgecdn.net','mediafiles.forgecdn.net','edge.forgecdn.net'];
      if(url.protocol!=='https:'||url.username||url.password||url.port||!hosts.includes(url.hostname))return;
      const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
      img.addEventListener('load',()=>slot.classList.add('has-project-art'),{once:true});
      img.addEventListener('error',()=>{img.remove();slot.classList.remove('has-project-art');},{once:true});
      slot.append(img);img.src=url.href;
    });
  }
  async function installCatalogItem(page, index, button) {
    const bucket=state.catalog[page], item=bucket.items[index];
    if (!item) return;
    const profile = profileForPage(page);
    if (!profile || profile.id !== bucket.profileId || bucket.source !== $(page+'-source').value || bucket.query !== $(page+'-query').value.trim()) return toast('Profilul sau filtrul s-a schimbat. Repetă căutarea.', true);
    if (button) { button.disabled=true; button.textContent='Instalez...'; }
    try {
      const result=await run('installContent',{source:item.source,kind:item.kind,id:item.id,profileId:profile.id});
      toast(`${result.title || item.title}: ${result.files.length} fișier(e) instalate.`);
      if (page === 'mods') await refreshMods(); else if(page === 'shaders') await refreshShaders(); else await refreshTextures();
    } catch(error) { toast(error.message, true); $(page+'-catalog-note').textContent='✕ '+error.message; }
    finally { if(button) {button.disabled=false;button.innerHTML=`${icon('download')} Instalează`;} await task(updateState); }
  }
  for (const page of ['mods','textures','shaders']) {
    bind(page+'-search','click',()=>searchCatalog(page));
    bind(page+'-query','keydown',event=>{ if(event.key==='Enter') searchCatalog(page); });
    bind(page+'-more','click',()=>searchCatalog(page,true));
    bind(page+'-source','change',()=> {state.catalog[page]={items:[],total:0,offset:0,loading:false}; $(page+'-results').innerHTML='<div class="empty-state">Apasă Caută pentru a încărca rezultate.</div>'; $(page+'-catalog-note').textContent=''; $(page+'-more').classList.add('hidden'); });
    bind(page+'-results','click',event=>{
      const install=event.target.closest('.catalog-install');
      const official=event.target.closest('.catalog-official');
      if(install) installCatalogItem(page,Number(install.dataset.index),install);
      if(official) {
        const item=state.catalog[page].items[Number(official.dataset.index)];
        if(item) task(()=>run('openExternal',item.url));
      }
    });
    if(page==='shaders') continue;
    bind(page+'-open-cf','click',() => task(()=>run('openExternal', page === 'mods' ? 'https://www.curseforge.com/minecraft/mc-mods' : 'https://www.curseforge.com/minecraft/texture-packs')));
    bind(page+'-save-key','click', async () => {
      const key=$(page+'-cf-key').value.trim();
      if (!key) return toast('Introdu o cheie API CurseForge aprobată.',true);
      try { await run('setCurseforgeKey',key); $('mods-cf-key').value=''; $('textures-cf-key').value=''; await refreshCurseforgeStatus(); toast('Cheia CurseForge a fost salvată criptat.'); }
      catch(error) {toast(error.message,true);} 
    });
    bind(page+'-clear-key','click',async()=> {const result=await task(()=>run('setCurseforgeKey','')); if(result) {await refreshCurseforgeStatus(); toast('Cheia CurseForge a fost ștearsă.');}});
  }
  bind('textures-profile','change',refreshTextures);
  bind('textures-list','click',async event => {
    const b=event.target.closest('.remove-texture');if(!b)return;
    if(!window.confirm(`Elimini ${b.dataset.file} din profil?`))return;
    await task(()=>run('removeTexture',$('textures-profile').value,b.dataset.file));await refreshTextures();
  });


  document.querySelectorAll('[data-page]').forEach(b => b.addEventListener('click', () => switchPage(b.dataset.page)));
  document.querySelectorAll('[data-window]').forEach(b => b.addEventListener('click', () => task(() => run(b.dataset.window))));
  bind('rail-account','click', () => switchPage('account'));
  bind('check-compatibility','click', async () => {
    const version = $('install-version').value, loader = $('install-loader').value;
    $('compatibility-result').textContent = 'Verific manifestul și compatibilitatea loaderului...';
    try {
      const result = await run('compatibility', { version, loader });
      $('compatibility-result').textContent = `✓ ${result.version} / ${loader}: ${result.detail} ${result.java ? 'Java necesar: '+result.java+'.' : ''}`;
    } catch (err) { $('compatibility-result').textContent = '✕ ' + err.message; }
  });
  bind('install-java-quick','click', () => {
    // Explicit quick-install control; the game installer also installs missing Java when requested.
    const profile=state.profiles.find(p=>p.id===state.selectedId);
    const version=profile?.base || $('install-version').value || '';
    const m=/^(\d+)\.(\d+)(?:\.(\d+))?/.exec(version);
    let major=21;
    if(m){const a=Number(m[1]),b=Number(m[2]),c=Number(m[3]||0);
      major = a>=26 ? 25 : a===1 && b<=16 ? 8 : a===1 && b===17 ? 16 : a===1 && (b<20 || b===20 && c<=4) ? 17 : 21;
    }
    $('java-install-version').value=String(major);
    switchPage('settings');
    $('install-java').click();
  });
  bind('install-java','click', async () => {
    const major = Number($('java-install-version').value);
    const button = $('install-java'); button.disabled = true;
    $('java-install-status').textContent = `Pregătesc Java ${major} din distribuția oficială Eclipse Temurin...`;
    try {
      const result = await run('installJava', major);
      $('java-install-status').textContent = `✓ Java ${major} ${result.alreadyInstalled ? 'era deja instalat' : 'a fost instalat'}: ${result.path}`;
      toast(`Java ${major} disponibil!`);
      await updateState(); await refreshJava();
    } catch (err) { $('java-install-status').textContent = '✕ ' + err.message; toast(err.message, true); }
    finally { button.disabled = false; }
  });
  bind('skin-import','click', async () => {
    const item = await task(() => run('importSkin', $('skin-model').value));
    if (item) { toast('Skin importat în biblioteca locală.'); state.skinFocusId = item.id; await task(refreshSkins); }
  });
  bind('skin-refresh','click', () => task(refreshSkins));
  bind('skins-list','click', async ev => {
    const rm = ev.target.closest('[data-remove-skin]');
    if (rm) {
      if (!window.confirm('Ștergi acest skin din biblioteca locală?')) return;
      const ok=await task(()=>run('removeSkin',rm.dataset.removeSkin));
      if(ok) {state.skinFocusId=''; await task(updateState); await task(refreshSkins);} return;
    }
    const target=ev.target.closest('[data-skin]'); if(target) await task(() => focusSkin(target.dataset.skin));
  });
  bind('skins-list','keydown', ev => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    if (ev.target.matches('[data-skin]')) { ev.preventDefault(); task(() => focusSkin(ev.target.dataset.skin)); }
  });
  bind('skin-choose','click',async () => {
    if(!state.skinFocusId) return;
    const ok=await task(() => run('chooseSkin',state.skinFocusId));
    if (ok) { await task(updateState); await task(refreshSkins); toast('Skin salvat. Folosește butonul de aplicare în joc pentru contul și profilul ales.'); }
  });
  bind('skin-local-apply','click',async () => {
    const profileId=$('skin-local-profile').value;
    if(!state.skinFocusId || !profileId) return;
    if(!window.confirm('Aplici skin-ul local pe profilul ales? Dacă lipsește, se instalează CustomSkinLoader din Modrinth. Skin-ul local este destinat clientului tău; ceilalți jucători nu îl văd automat.')) return;
    const ok=await task(()=>run('applyLocalSkin',{id:state.skinFocusId,profileId}));
    if(ok){await task(updateState);await task(refreshSkins);toast('Skin pregătit. Pornește profilul ales și verifică prin F5.');}
  });
  bind('skin-upload','click',async () => {
    if(!state.skinFocusId) return;
    const ok=await task(() => run('uploadSkin', state.skinFocusId));
    if(ok) { await task(updateState); await task(refreshSkins); toast('Skin actualizat pe profilul Microsoft Minecraft!'); }
  });
  bind('quick-profile','change', event => { state.selectedId = event.target.value; renderProfiles(); });
  bind('mods-profile','change', refreshMods);
  bind('install-loader','change',updateInstallLoader);
  bind('refresh-versions','click',() => task(loadVersions));
  bind('install-button','click',startInstall);
  bind('hide-install-error','click', () => $('install-error-panel').classList.add('hidden'));
  bind('copy-install-error','click', async () => {
    const result = await task(() => run('copyDiagnostics'));
    if (result) toast('Jurnalul instalării a fost copiat!');
  });
  bind('view-install-logs','click', () => task(() => run('openLogs')));
  bind('copy-diagnostics','click', async () => { const result = await task(() => run('copyDiagnostics')); if (result) toast('Jurnal copiat în clipboard!'); });
  bind('open-logs','click', () => task(() => run('openLogs')));
  bind('download-center-open','click',()=>{renderDownloads();$('download-center').showModal();});
  bind('download-center-close','click',()=>$('download-center').close());
  bind('dc-clear','click',()=>{downloads.history=[];renderDownloads();});
  bind('play-button','click',() => {
    if ($('play-button').dataset.playState === 'missing') { switchPage('versions'); return; }
    if ($('play-button').dataset.playState === 'ready') return startGame(false);
  });
  bind('hero-launch','click',() => $('promo-join').click());
  bind('promo-join','click',() => {
    if (!state.settings.serverHost) { switchPage('servers'); toast('Completează adresa serverului pentru conectarea directă.'); return; }
    startGame(true);
  });
  bind('hero-discord','click',() => {
    if (!state.settings.discordUrl) { switchPage('servers'); toast('Introdu linkul Discord în pagina Servere.'); return; }
    task(() => run('openExternal', state.settings.discordUrl));
  });
  bind('account-offline','click', async () => {
    const account = await task(() => run('offlineLogin', $('offline-name').value.trim()));
    if (account) { toast(`Profil offline activ: ${account.name}`); await task(updateState); switchPage('home'); }
  });
  bind('offline-name','keydown', event => { if (event.key === 'Enter') $('account-offline').click(); });
  bind('account-login','click', async () => { const result = await task(() => run('login')); if (result) { toast('Autentificare reușită!'); await task(updateState); } });
  bind('account-logout','click', async () => { await task(() => run('logout')); await task(updateState); });
  bind('pick-optifine','click',async() => {
    const file = await task(() => run('pickOptifine'));
    if (file) { state.optifineJar = file; $('optifine-file').textContent = `Selectat: ${file}`; toast('Fișier OptiFine selectat.'); }
  });
  bind('get-optifine','click',() => task(() => run('openExternal','https://optifine.net/downloads')));
  bind('save-server','click',async() => {
    const settings = await task(() => run('saveSettings', {
      serverHost: $('server-host').value, serverPort: Number($('server-port').value), discordUrl: $('discord-url').value
    }));
    if (settings) { toast('Datele serverului au fost salvate.'); await task(updateState); await refreshServer(); }
  });
  bind('check-server','click', refreshServer);
  bind('settings-ram','input',updateRamLabel);
  bind('performance-profile','change', () => {
    state.perfSuggestions = [];
    state.perfSuggestionProfile = '';
    $('perf-mod-results').innerHTML = '<div class="empty-state">Profil schimbat. Apasă „Caută compatibilitate” pentru rezultate noi.</div>';
    task(refreshPerformance);
  });
  bind('perf-modes','click', async event => {
    const button = event.target.closest('[data-mode]'); if (!button) return;
    const previous = state.settings.performanceMode || 'custom';
    const mode = button.dataset.mode;
    if (previous === mode) return;
    await savePreference('performanceMode', mode, button);
    renderPerformance(); await task(refreshPerformance);
  });
  bind('perf-find-mods','click', () => task(findPerformanceMods));
  bind('perf-mod-results','click', async event => {
    const button = event.target.closest('.perf-install-mod'); if (!button || button.disabled) return;
    const entry = state.perfSuggestions[Number(button.dataset.index)];
    if (!entry?.item || !state.perfSuggestionProfile || state.perfSuggestionProfile !== $('performance-profile').value) return;
    if (state.running) return toast('Închide Minecraft înainte să instalezi moduri.', true);
    button.disabled = true; button.textContent = 'Instalez...';
    try {
      const result = await run('installContent', { source:'modrinth', kind:'mod', id:entry.item.id, profileId:state.perfSuggestionProfile });
      toast(`${result.title || entry.name} instalat: ${result.files.join(', ')}`);
    } catch (error) { toast(error.message, true); }
    finally { button.disabled = false; button.textContent = 'Instalează'; }
  });
  document.querySelectorAll('.theme-choice').forEach(button => button.addEventListener('click', async () => {
    const current = state.settings.theme || 'astral';
    if (current === button.dataset.theme) return;
    await savePreference('theme', button.dataset.theme, button);
    renderAppearance();
  }));
  bind('appearance-premium-effects','change', event => savePreference('premiumEffects', event.target.checked, event.target).then(renderAppearance));
  bind('appearance-ambient','change', event => savePreference('animatedBackground', event.target.checked, event.target).then(renderAppearance));
  bind('appearance-reduced-motion','change', event => savePreference('reduceMotion', event.target.checked, event.target).then(renderAppearance));
  // No work when the performance page is hidden; only cheap hardware readings.
  setInterval(() => { if (state.page === 'performance' && backend) task(refreshPerformance); }, 6000);
  bind('settings-ram','change', async event => {
    const previous = state.settings.ramMB;
    try {
      state.settings = await run('saveSettings', { ramMB:Number(event.target.value), performanceMode:'custom' });
      toast('Memoria manuală salvată · Performance Mode: CUSTOM.');
    } catch (error) { event.target.value = previous || 1024; updateRamLabel(); toast(error.message, true); }
    renderPerformance();
  });
  bind('settings-auto-hide','change', event => savePreference('autoHideLauncher', event.target.checked, event.target));
  bind('settings-discord-presence','change', async event => {
    await savePreference('discordPresence', event.target.checked, event.target);
    renderDiscord();
  });
  bind('settings-discord-version','change', async event => {
    await savePreference('discordShowVersion', event.target.checked, event.target);
    renderDiscord();
  });
  bind('discord-refresh','click', async () => {
    if (!state.settings.discordPresence) return toast('Activează Discord Rich Presence mai întâi.');
    await task(() => run('discordRefresh'));
    toast('Am verificat conexiunea. Dacă Discord este închis, reîncerc automat.');
  });
  bind('discord-open-community','click', () => {
    if (!state.settings.discordUrl) { switchPage('servers'); return; }
    task(() => run('openExternal', state.settings.discordUrl));
  });
  bind('save-settings','click',async() => {
    const settings = await task(() => run('saveSettings', {
      ramMB: Number($('settings-ram').value), javaPath: $('settings-java').value,
      width: Number($('settings-width').value), height: Number($('settings-height').value),
      fullscreen: $('settings-fullscreen').checked, showSnapshots: $('settings-snapshots').checked
    }));
    if (settings) { toast('Setări salvate.'); await task(updateState); }
  });
  bind('choose-java','click', async () => { const j = await task(() => run('pickJava')); if (j) { toast(`Java ${j.major} selectat!`); await task(updateState); await refreshJava(); } });
  bind('detect-java','click', refreshJava);
  bind('open-game-root','click', () => task(() => run('openGameFolder')));
  bind('open-mods','click', () => { const id=$('mods-profile').value; if (id) task(() => run('openMods',id)); });
  bind('add-mods','click', async () => { const id=$('mods-profile').value; if (id) { const files=await task(()=>run('addMods',id)); if(files) {toast('Modurile au fost importate.'); await refreshMods();} } });
  bind('mods-list','click',async event => {
    const b=event.target.closest('.remove-mod'); if(!b) return;
    if(!window.confirm(`Elimini ${b.dataset.file} din profil?`)) return;
    await task(() => run('removeMod',$('mods-profile').value,b.dataset.file)); await refreshMods();
  });
  bind('open-textures','click',() => { const id=$('textures-profile').value; if(id) task(() => run('openTextures',id)); });
  bind('add-textures','click',async() => { const id=$('textures-profile').value; if(!id) return; const files=await task(() => run('addTextures',id)); if(files) { toast(`${files.length} pachete importate.`); await refreshTextures(); } });
  bind('profile-list','click',event => {
    const b=event.target.closest('.profile-play'); if(!b) return;
    state.selectedId=b.dataset.profile; renderProfiles(); startGame(false,b.dataset.profile);
  });

  function chart(canvas,values){
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;c.clearRect(0,0,w,h);
    c.strokeStyle='#ffffff14';c.lineWidth=1;for(const y of [1,h/2,h-1]){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}
    if(values.length<2)return;const accent=getComputedStyle(document.body).getPropertyValue('--ev-accent').trim()||'#b24eff';c.strokeStyle=accent;c.lineWidth=2;c.beginPath();let started=false;
    values.forEach((v,i)=>{if(v===null){started=false;return;}const x=i*w/29,y=h-2-v*(h-4)/100;if(started)c.lineTo(x,y);else c.moveTo(x,y);started=true;});c.stroke();
  }
  async function refreshMeter(){
    if(!backend||document.hidden||meterBusy)return;
    meterBusy=true;try{const m=await run('systemMeter');eclipse.meter(m);if(state.page!=='performance')return;
      for(const key of ['cpu','ram']){const value=Number.isFinite(m[key])?Math.max(0,Math.min(100,m[key])):null;$("meter-"+key).textContent=value===null?'—':value+'%';const bar=$("meter-"+key+'-bar');if(value===null)bar.removeAttribute('value');else bar.value=value;meterHistory[key].push(value);if(meterHistory[key].length>30)meterHistory[key].shift();chart($("meter-"+key+'-chart'),meterHistory[key]);}
      $('meter-status').textContent='● LIVE · 2 s';$('meter-detail').textContent=`RAM ${(m.usedMB/1024).toFixed(1)} / ${(m.totalMB/1024).toFixed(1)} GB`; $('meter-launcher').textContent=m.launcherMB+' MB';
    }catch(err){eclipse.meter(null);$('meter-status').textContent='Indisponibil';$('meter-detail').textContent=err.message;for(const key of ['cpu','ram']){$(`meter-${key}`).textContent='—';$(`meter-${key}-bar`).removeAttribute('value');} $('meter-launcher').textContent='—';}finally{meterBusy=false;}
  }
  function showDialog(id){const target=$(id);document.querySelectorAll('dialog[open]').forEach(d=>{if(d!==target)d.close();});if(!target.open)target.showModal();}
  function renderUpdate(r){
    if(!r)return;
    eclipse.update(r);
    $('update-current').textContent='v'+r.current;$('update-latest').textContent=r.latest?'v'+r.latest:'—';$('update-hero').dataset.status=r.status;
    const statuses={idle:['NEVERIFICAT','Verifică dacă există o versiune nouă.','Canal GitHub Releases · stabil'],checking:['VERIFICARE','Caut versiuni stabile…','Conectare la canalul oficial GitHub'],available:['ACTUALIZARE DISPONIBILĂ','O nouă versiune este disponibilă.','Instalează aplicația din GitHub Releases pentru actualizări automate.'],current:['CANAL STABIL','Nu există o versiune stabilă mai nouă.','Folosești cea mai recentă versiune publicată.'],unavailable:['CANAL INDISPONIBIL','Nicio versiune stabilă publicată sau accesibilă.','Verifică publicarea unei versiuni.'],'no-installer':['PUBLICARE INCOMPLETĂ','Versiune nouă fără setup.','Instalatorul nu este disponibil în release.'],'manual-only':['METADATE LIPSĂ','Actualizare disponibilă manual.','Lipsește latest.yml sau instalatorul NSIS.'],downloading:['DESCĂRCARE','Descarc actualizarea…','Verificarea integrității este gestionată de motorul de actualizare.'],downloaded:['GATA DE INSTALARE','Actualizarea a fost descărcată.','Repornește launcherul pentru instalare; închide Minecraft înainte.'],installing:['INSTALARE','Se pregătește repornirea…','Nu întrerupe instalarea.'],error:['EROARE','Actualizarea nu a reușit.',r.error||'Încearcă din nou.']};
    const [label,title,detail]=statuses[r.status]||statuses.unavailable;$('update-state').textContent=label;$('update-message').textContent=title;$('update-detail').textContent=detail;
    $('update-dot').hidden=!['available','manual-only','downloading','downloaded'].includes(r.status);$('update-notes').textContent=r.notes||'';$('update-notes').hidden=!r.notes;
    $('update-progress').hidden=!['downloading','downloaded'].includes(r.status);$('update-percent').value=r.percent||0;$('update-transfer').textContent=Math.round(r.percent||0)+'%'+(r.status==='downloading'?' · '+formatBytes(r.bytesPerSecond)+'/s · '+formatBytes(r.transferred)+' / '+formatBytes(r.total):' · Descărcare finalizată');
    $('update-install').hidden=r.status!=='downloaded';$('update-check').disabled=['checking','downloading','installing','downloaded'].includes(r.status);
    if(r.status==='downloaded'&&checkedVersion!==r.latest){checkedVersion=r.latest;toast('AstralNetwork v'+r.latest+' este pregătit. Deschide Update Center pentru instalare.');}
  }
  async function checkUpdate(background=false){
    if(updateBusy)return;updateBusy=true;
    try{const r=await run('checkUpdate');renderUpdate(r);if(background&&['available','manual-only'].includes(r.status)&&checkedVersion!==r.latest){checkedVersion=r.latest;toast('AstralNetwork v'+r.latest+' este disponibil.');}}
    catch(err){renderUpdate({status:'error',current:$('update-current').textContent.replace(/^v/,''),error:err.message});}finally{updateBusy=false;}
  }
  const commands=[['Acasă','Pagina principală','home','home'],['Cont Minecraft','Autentificare și profil','account','user'],['Skin Studio','Personaj 3D, skin-uri','skins','shirt'],['Versiuni','Instalează Minecraft','versions','box'],['Moduri','Modrinth, CurseForge','mods','puzzle'],['Texturi','Pachete de resurse','textures','image'],['Shadere','Pachete Modrinth','shaders','shader'],['Servere','Conectare la server','servers','server'],['Performanță','CPU, RAM, optimizare','performance','bolt'],['Theme Studio','Aspect, culori, fundal','appearance','palette'],['Setări','Java, memorie, rezoluție','settings','settings'],['Download Center','Descărcări și istoric','download-center','download'],['Update Center','Actualizări și versiuni','update-center','refresh'],['Instalează Java','Deschide setările Java','java','download']];
  let commandIndex=0,filteredCommands=[];
  const normalizeCommand=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function renderCommands(){const q=normalizeCommand($('command-query').value.trim());filteredCommands=commands.filter(c=>normalizeCommand(c.slice(0,3).join(' ')).includes(q));commandIndex=Math.max(0,Math.min(commandIndex,filteredCommands.length-1));const box=$('command-results');box.replaceChildren();if(!filteredCommands.length){const p=document.createElement('p');p.className='hint';p.textContent='Nicio comandă găsită.';box.append(p);}filteredCommands.forEach(([title,desc,target,ic],i)=>{const b=document.createElement('button');b.type='button';b.className='command-row'+(i===commandIndex?' selected':'');b.dataset.index=i;b.innerHTML=icon(ic)+'<span><strong>'+escapeHtml(title)+'</strong><small>'+escapeHtml(desc)+'</small></span><span>↵</span>';b.addEventListener('click',()=>executeCommand(i));box.append(b);});}
  function executeCommand(i){const item=filteredCommands[i];if(!item)return;$('command-center').close();const target=item[2];if(target==='download-center'){renderDownloads();showDialog(target);}else if(target==='update-center')showDialog(target);else if(target==='java'){switchPage('settings');$('install-java').scrollIntoView({block:'nearest'});$('install-java').focus();}else switchPage(target);}
  function openCommands(){commandIndex=0;$('command-query').value='';showDialog('command-center');renderCommands();$('command-query').focus();}
  bind('command-open','click',openCommands);bind('command-close','click',()=>$('command-center').close());
  bind('command-query','input',()=>{commandIndex=0;renderCommands();});
  bind('command-query','keydown',e=>{if(e.key==='Enter'){e.preventDefault();executeCommand(commandIndex);}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!filteredCommands.length)return;commandIndex=(commandIndex+(e.key==='ArrowDown'?1:-1)+filteredCommands.length)%filteredCommands.length;renderCommands();$('command-results').children[commandIndex]?.scrollIntoView({block:'nearest'});}});
  document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='k'){e.preventDefault();if($('command-center').open)$('command-center').close();else openCommands();}});
  bind('update-open','click',()=>{showDialog('update-center');if(backend)task(async()=>renderUpdate(await run('updateState')));});bind('update-install','click',()=>task(()=>run('installUpdate')));bind('update-close','click',()=>$('update-center').close());bind('update-check','click',()=>checkUpdate());bind('update-release','click',()=>task(()=>run('openReleases')));
  bind('update-auto','change',e=>savePreference('updateCheckOnStart',e.target.checked,e.target).then(renderAppearance));
  for(const [id,key] of [['studio-accent','accentStyle'],['studio-background','backgroundStyle'],['studio-motion','motionSpeed']])bind(id,'change',e=>savePreference(key,e.target.value,e.target).then(renderAppearance));
  bind('studio-opacity','input',e=>{$('studio-opacity-value').textContent=e.target.value+'%';document.body.style.setProperty('--studio-opacity',e.target.value+'%');});
  bind('studio-opacity','change',e=>savePreference('panelOpacity',Number(e.target.value),e.target).then(renderAppearance));
  bind('studio-reset','click',async()=>{const result=await task(()=>run('saveSettings',{theme:'astral',accentStyle:'theme',backgroundStyle:'nebula',panelOpacity:90,motionSpeed:'normal',animatedBackground:true,premiumEffects:true,reduceMotion:false}));if(result){state.settings=result;renderAppearance();toast('Theme Studio resetat.');}});
  bind('skin-left','click',()=>skinViewer.rotate(-.4));bind('skin-right','click',()=>skinViewer.rotate(.4));bind('skin-spin','click',()=>skinViewer.setSpin(!skinViewer.spinning));bind('skin-reset','click',()=>skinViewer.reset());
  document.addEventListener('visibilitychange',()=>{skinViewer.schedule();if(!document.hidden)refreshMeter();});
  setInterval(refreshMeter,2000);
  async function boot() {
    if (!backend) {
      $('status-minecraft-text').textContent = 'Preview';
      $('status-java-text').textContent = 'Nedisponibil';
      $('progress-text').textContent = 'Mod previzualizare · rulează npm start';
      state.versions = [{ id:'1.21.8',type:'release' },{ id:'1.20.1',type:'release' }];
      render();
      launchSplashOnce();
      return;
    }
    await task(updateState);
    launchSplashOnce();
    if (backend.subscribe) {
      backend.subscribe('update-status', renderUpdate);
      backend.subscribe('state', data => applyRemote(data));
      backend.subscribe('discord-status', message => { state.discordStatus = message; renderDiscord(); });
      backend.subscribe('window-state', ({ maximized } = {}) => { document.body.classList.toggle('window-maximized', !!maximized); });
      backend.subscribe('progress', progress);
      backend.subscribe('log', data => { state.logs.push(String(data)); if(state.logs.length>180) state.logs.shift(); renderLogs(); });
    }
    refreshMeter();
    if(state.settings.updateCheckOnStart)checkUpdate(true);
    loadVersions();
    refreshJava();
    refreshServer();
    refreshCurseforgeStatus();
  }
  if (typeof osReducedMotion.addEventListener === 'function') osReducedMotion.addEventListener('change', applyAppearance);
  eclipse.init({page:switchPage,dialog:showDialog,motion:visualEffectsEnabled,save:async(key,value,control)=>{if(!backend){state.settings={...state.settings,[key]:value};renderAppearance();return;}await savePreference(key,value,control);renderAppearance();}});
  renderDownloads();
  boot();
})();
