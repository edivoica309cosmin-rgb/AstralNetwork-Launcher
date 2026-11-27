'use strict';
// Orthographic textured cuboids. No WebGL dependency, no network requests.
(() => {
  class SkinViewer {
    constructor(canvas,spinButton){
      this.canvas=canvas;this.ctx=canvas.getContext('2d');this.spinButton=spinButton;this.yaw=-.55;this.pitch=-.15;this.model='classic';this.image=null;this.spinning=false;this.visible=false;this.motion=true;this.frame=0;this.generation=0;
      let drag=null;
      canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);this.setSpin(false);});
      canvas.addEventListener('pointermove',e=>{if(!drag)return;this.yaw+=(e.clientX-drag.x)*.014;this.pitch=Math.max(-.65,Math.min(.65,this.pitch+(e.clientY-drag.y)*.009));drag={x:e.clientX,y:e.clientY};this.draw();});
      for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,()=>drag=null);
      canvas.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();this.setSpin(false);if(e.key==='ArrowLeft'||e.key==='ArrowRight')this.rotate(e.key==='ArrowLeft'?-.3:.3);else {this.pitch=Math.max(-.65,Math.min(.65,this.pitch+(e.key==='ArrowUp'?-.15:.15)));this.draw();}});
      this.draw();
    }
    load(url,model){this.model=model;const token=++this.generation;this.image=null;this.draw();if(!url)return;const img=new Image();img.onload=()=>{if(token!==this.generation)return;if(img.width!==64||img.height!==64)return;this.image=img;this.draw();};img.src=url;}
    setVisible(v){this.visible=v;this.schedule();}
    setMotion(v){this.motion=v;if(!v)this.setSpin(false);this.spinButton.disabled=!v;}
    setSpin(v){this.spinning=!!v&&this.motion;this.spinButton.setAttribute('aria-pressed',String(this.spinning));this.spinButton.textContent=this.spinning?'Oprește rotirea':'Rotire automată';this.schedule();}
    schedule(){cancelAnimationFrame(this.frame);this.frame=0;if(this.spinning&&this.visible&&!document.hidden){let last=0;const tick=t=>{if(!this.spinning||!this.visible||document.hidden)return;this.yaw+=last?Math.min(50,t-last)*.0007:0;last=t;this.draw();this.frame=requestAnimationFrame(tick);};this.frame=requestAnimationFrame(tick);}}
    rotate(delta){this.setSpin(false);this.yaw+=delta;this.draw();}
    reset(){this.setSpin(false);this.yaw=-.55;this.pitch=-.15;this.draw();}
    draw(){
      const c=this.ctx,W=this.canvas.width,H=this.canvas.height;c.clearRect(0,0,W,H);c.imageSmoothingEnabled=false;
      const cy=Math.cos(this.yaw),sy=Math.sin(this.yaw),cp=Math.cos(this.pitch),sp=Math.sin(this.pitch),scale=7.15;
      const proj=([x,y,z])=>{const xx=x*cy+z*sy,zz=-x*sy+z*cy;return [W/2+xx*scale,H/2+(y*cp-zz*sp)*scale,y*sp+zz*cp];};
      const faces=[];
      // Each face uses the exact unfolded Minecraft skin UV layout. Front is +Z.
      const box=(x,y,z,w,h,d,u,v,inflate=0,layer=false)=>{
        const a=x-inflate,b=x+w+inflate,t=y-inflate,k=y+h+inflate,f=z+d+inflate,r=z-inflate;
        const face=(pts,uv,color)=>{const p=pts.map(proj);const ux=p[1][0]-p[0][0],uy=p[1][1]-p[0][1],vx=p[2][0]-p[0][0],vy=p[2][1]-p[0][1];if(ux*vy-uy*vx<=.001)return;faces.push({p,uv,color,layer,depth:p.reduce((s,q)=>s+q[2],0)/4});};
        face([[a,t,f],[b,t,f],[a,k,f],[b,k,f]],[u+d,v+d,w,h],'#a58ae0');
        face([[b,t,r],[a,t,r],[b,k,r],[a,k,r]],[u+d+w+d,v+d,w,h],'#695492');
        face([[a,t,r],[a,t,f],[a,k,r],[a,k,f]],[u,v+d,d,h],'#7962ad');
        face([[b,t,f],[b,t,r],[b,k,f],[b,k,r]],[u+d+w,v+d,d,h],'#7e63b5');
        face([[a,t,r],[b,t,r],[a,t,f],[b,t,f]],[u+d,v,w,d],'#c6aff6');
        face([[a,k,f],[b,k,f],[a,k,r],[b,k,r]],[u+d+w,v,w,d],'#55427f');
      };
      const arm=this.model==='slim'?3:4;
      const parts=[[-4,-16,-4,8,8,8,0,0,32,0,.45],[-4,-8,-2,8,12,4,16,16,16,32,.24],[-4-arm,-8,-2,arm,12,4,40,16,40,32,.23],[4,-8,-2,arm,12,4,32,48,48,48,.23],[-4,4,-2,4,12,4,0,16,0,32,.22],[0,4,-2,4,12,4,16,48,0,48,.22]];
      for(const [x,y,z,w,h,d,u,v,ou,ov,pad] of parts){box(x,y,z,w,h,d,u,v);if(this.image)box(x,y,z,w,h,d,ou,ov,pad,true);}
      faces.sort((a,b)=>a.depth-b.depth || Number(a.layer)-Number(b.layer));
      for(const {p,uv,color,layer} of faces){const [x,y,w,h]=uv;const [o,a,b]=p;c.save();c.setTransform((a[0]-o[0])/w,(a[1]-o[1])/w,(b[0]-o[0])/h,(b[1]-o[1])/h,o[0],o[1]);if(this.image)c.drawImage(this.image,x,y,w,h,0,0,w,h);else if(!layer){c.fillStyle=color;c.fillRect(0,0,w,h);c.strokeStyle='#342449';c.lineWidth=.1;c.strokeRect(.05,.05,w-.1,h-.1);}c.restore();}
      if(!this.image){c.fillStyle='#dbc9f7';c.font='11px Segoe UI';c.textAlign='center';c.fillText('Importă un skin PNG',W/2,H-7);}
    }
  }
  window.AstralSkinViewer=SkinViewer;
})();
