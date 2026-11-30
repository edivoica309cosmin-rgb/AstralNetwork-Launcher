'use strict';
// Local-only interactive chrome. All telemetry and state come from the launcher.
window.AstralEclipse = (() => {
  const $=id=>document.getElementById(id);
  const notices=[];let unread=0,settings={},audio=null,frame=0,api=null;
  function page(id){
    const home = id === 'home';
    document.body.classList.toggle('eclipse-home',home);
    $('eclipse-home-rail').hidden = !home;
  }
  function profile(p,mode){
    $('island-version').textContent=p?'Minecraft '+(p.base||p.versionId||p.name):'Minecraft';
    $('island-game').dataset.state=mode;
    $('island-game-state').textContent=({ready:'Gata de lansare',running:'În joc',launching:'Se lansează…',busy:'Se pregătește…',missing:'Alege un profil'})[mode]||'Alege un profil';
    $('island-game').title=$('island-version').textContent+' · '+$('island-game-state').textContent;
  }
  function transfer(op,percent){$('island-download-label').textContent=op?(percent===null?'În lucru…':percent+'% transfer'):'Nicio activitate';$('download-center-open').classList.toggle('eclipse-active-transfer',!!op);$('download-center-open').title='Descărcări · '+$('island-download-label').textContent;}
  function update(r){$('island-update-label').textContent=({checking:'Verific…',downloading:'Update '+Math.round(r.percent||0)+'%',downloaded:'Update gata',available:'Update nou','manual-only':'Update nou',current:'Canal stabil',unavailable:'Indisponibil','no-installer':'Setup lipsă',error:'Eroare',idle:'Neverificat'})[r.status]||'Actualizări';$('update-open').title='Actualizări · '+$('island-update-label').textContent;}
  function meter(m){
    if(Number.isFinite(m?.totalMB)){const low=m.totalMB<=4096;document.body.classList.toggle('eclipse-low-resource',low);$('eclipse-resource-note').hidden=!low;}
    for(const k of ['cpu','ram']){
      const value=Number.isFinite(m?.[k])?Math.round(Math.max(0,Math.min(100,m[k]))):null;
      const text=value===null?'—':value+'%';
      $('island-'+k).textContent=text;$('eclipse-'+k).textContent=text;
      for(const prefix of ['eclipse','island']){
        const bar=$(prefix+'-'+k+'-bar');
        bar.parentElement.dataset.load=value===null?'unknown':value>=85?'high':'normal';
        if(value===null)bar.removeAttribute('value');else bar.value=value;
      }
    }
    $('eclipse-meter-detail').textContent=Number.isFinite(m?.totalMB)&&Number.isFinite(m?.usedMB)?`RAM ${(m.usedMB/1024).toFixed(1)} / ${(m.totalMB/1024).toFixed(1)} GB`:'Telemetrie indisponibilă';
  }
  function renderNotices(){const root=$('eclipse-notice-list');root.replaceChildren();if(!notices.length){const p=document.createElement('p');p.className='hint';p.textContent='Nicio notificare în această sesiune.';root.append(p);}for(const n of notices){const div=document.createElement('div');div.className='eclipse-notice'+(n.error?' error':'');const t=document.createElement('strong');t.textContent=n.message;const stamp=document.createElement('small');stamp.textContent=new Date(n.at).toLocaleTimeString('ro-RO');div.append(t,stamp);root.append(div);} $('eclipse-notice-clear').disabled=!notices.length;$('island-notice-count').hidden=!unread;$('island-notice-count').textContent=String(unread);}
  async function sound(kind='click',force=false){if(!force&&!settings.eclipseSound)return;const volume=(settings.eclipseVolume??30)/100;if(volume<=0)return;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audio ||=new AC();if(audio.state==='suspended')await audio.resume();if(audio.state!=='running')return;const t=audio.currentTime;const osc=audio.createOscillator(),gain=audio.createGain();osc.type='sine';osc.frequency.setValueAtTime(kind==='error'?220:kind==='notice'?620:440,t);osc.frequency.exponentialRampToValueAtTime(kind==='error'?140:kind==='notice'?850:650,t+.09);gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(Math.max(.0002,.065*volume),t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+.13);osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+.14);osc.onended=()=>{osc.disconnect();gain.disconnect();};}catch{/* sound is optional */}}
  function notice(message,error){notices.unshift({message:String(message),error:!!error,at:Date.now()});if(notices.length>40)notices.pop();if(!$('eclipse-notice-dialog').open)unread=Math.min(99,unread+1);renderNotices();sound(error?'error':'notice');}
  function preferences(s){settings=s||{};document.body.dataset.eclipseWall=['eclipse','aurora','still'].includes(settings.eclipseWallpaper)?settings.eclipseWallpaper:'eclipse';document.body.classList.toggle('eclipse-interactive',settings.eclipseInteractive!==false);$('eclipse-ambient').checked=settings.animatedBackground!==false;$('eclipse-reduced').checked=!!settings.reduceMotion;$('eclipse-interactive').checked=settings.eclipseInteractive!==false;$('eclipse-sound').checked=!!settings.eclipseSound;$('eclipse-volume').value=settings.eclipseVolume??30;$('eclipse-volume-label').textContent=$('eclipse-volume').value+'%';document.querySelectorAll('[data-wall]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.wall===document.body.dataset.eclipseWall));});}
  function init(callbacks){api=callbacks;const on=(id,fn)=>$(id).addEventListener('click',fn);on('eclipse-footer-update',()=>$('update-open').click());for(const id of ['eclipse-control-open','eclipse-wall-open','eclipse-sound-open'])on(id,()=>{preferences(settings);api.dialog('eclipse-control-dialog');if(id==='eclipse-sound-open')$('eclipse-sound').focus();});on('eclipse-control-close',()=>$('eclipse-control-dialog').close());on('island-notifications',()=>{unread=0;renderNotices();api.dialog('eclipse-notice-dialog');});on('eclipse-notice-close',()=>$('eclipse-notice-dialog').close());on('eclipse-notice-clear',()=>{notices.length=0;unread=0;renderNotices();});
    document.querySelectorAll('[data-wall]').forEach(b=>b.addEventListener('click',()=>api.save('eclipseWallpaper',b.dataset.wall,b)));
    for(const [id,key] of Object.entries({'eclipse-ambient':'animatedBackground','eclipse-interactive':'eclipseInteractive','eclipse-reduced':'reduceMotion','eclipse-sound':'eclipseSound'}))$(id).addEventListener('change',e=>api.save(key,e.target.checked,e.target));
    $('eclipse-volume').addEventListener('input',e=>$('eclipse-volume-label').textContent=e.target.value+'%');$('eclipse-volume').addEventListener('change',e=>api.save('eclipseVolume',Number(e.target.value),e.target));
    on('eclipse-sound-test',()=>sound('notice',true));document.addEventListener('click',e=>{if(e.isTrusted&&e.target.closest('button:not(:disabled)')&&!e.target.closest('#eclipse-sound-test'))sound();});
    const hero=document.querySelector('#page-home .hero');const reset=()=>{cancelAnimationFrame(frame);hero.style.setProperty('--eclipse-x','0px');hero.style.setProperty('--eclipse-y','0px');};hero.addEventListener('pointerleave',reset);hero.addEventListener('pointermove',e=>{if(document.body.classList.contains('eclipse-low-resource')||settings.eclipseInteractive===false||!api.motion()||settings.eclipseWallpaper==='still'||e.pointerType==='touch')return;const r=hero.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{hero.style.setProperty('--eclipse-x',x*18+'px');hero.style.setProperty('--eclipse-y',y*12+'px');});});page('home');preferences(settings);renderNotices();
  }
  return {init,page,profile,transfer,update,meter,notice,preferences};
})();
