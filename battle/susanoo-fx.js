/* Susanoo FX layer.
   v714 Kakashi: flying projectile (fx.spawn + speed). The body only plays the throw; damage is the projectile hit ellipse.
   v716 Itachi: attached slash-arc (fx.kind==='attached' + fx.bind). The body only plays the sword pose; the arc is a
   separate atlas planted on the foot pin and drawn above the body. Damage stays on the body's strike rects. */
(()=>{
const cfg=key=>window.SKILL_MOTION_DATA?.[key+':ultimate']?.fx||null;
window.SusanooFx={
 fx:[],metrics:{spawned:0,hits:0},
 clear(){this.fx=[];},
 // spawn when the body clip enters a listed throw frame (throw frames last >200 ms, longer than any game step)
 track(){
  for(const q of SkillArt.active){
   const F=q.slot==='ultimate'&&q.unit?.key?cfg(q.unit.key):null;
   if(!F||F.kind==='attached'||q.age<0||q.cancelled||q.age>=q.duration)continue;
   const f=SkillArt.frame(q),prev=q.fxFrame;q.fxFrame=f;
   if(prev===undefined||prev===f)continue;
   F.spawn.forEach(sp=>{if(f===sp.frame)this.spawn(q,F,sp);});   // frame ids are not time-ordered (A/B halves interleave), so no skip-over rule
  }
 },
 spawn(q,F,sp){
  const a=q.actor,face=q.facing||a.facing||1,sc=SkillMotion.scale(q);
  const ox=a.x+face*sp.muzzle[0]*sc,oy=a.y+sp.muzzle[1]*sc;
  const e=q.target?.hp>0&&dist(q.target,a)<=q.kit.range+60?q.target:Growth.nearestEnemy(a,q.kit.range+60);
  let phi=F.defaultAngle??.12;
  if(e){const dx=(e.x-ox)*face,dy=e.y-24-oy;phi=clamp(Math.atan2(dy,dx),-.7,2.4);}   // aims at the enemy, also at enemies right under / behind the hand
  this.fx.push({q,a,key:q.unit.key,x:ox,y:oy,face,phi,vx:Math.cos(phi)*face*F.speed,vy:Math.sin(phi)*F.speed,age:0,dist:0,sc,damage:q.damage*(F.damageMul||1),radius:q.radius,hit:new Set()});
  if(this.fx.length>60)this.fx.shift();this.metrics.spawned++;
 },
 // the kit's own control effect (same rules as the body pulses in SkillArt.update)
 status(p,e){const k=p.q.kit;if(k.status==='stun'&&e!==s.boss)e.skillStun=Math.max(e.skillStun||0,.35);else if(k.status==='slow')e.slow=Math.max(e.slow||0,k.statusDuration||2);else if(k.status==='burn')e.skillBurn={left:2,next:.5,damage:p.q.damage*.04};},
 update(dt){
  this.track();
  for(const p of this.fx){
   const F=cfg(p.key);if(!F){p.dist=1e9;continue;}
   p.age+=dt;const px=p.x,py=p.y,step=F.speed*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.dist+=step;
   const n=Math.max(1,Math.ceil(step/10));
   for(let k=1;k<=n;k++){
    const g={x:px+(p.x-px)*k/n,y:py+(p.y-py)*k/n,rx:Math.min(p.radius,F.hit[0]*F.scale*p.sc),ry:Math.min(p.radius,F.hit[1]*F.scale*p.sc)};p.geometry=g;
    for(const e of skillTargets())if(e.hp>0&&!p.hit.has(e)&&SkillMotion.ellipse(g,e)){p.hit.add(e);hit(e,p.damage);this.metrics.hits++;this.status(p,e);}
   }
  }
  this.fx=this.fx.filter(p=>{const F=cfg(p.key);return F&&p.dist<F.range;});
 },
 draw(entities){
  // planted slash-arc (Itachi v716): bind FX frames to the body clip, draw at the foot pin ABOVE the body
  for(const q of SkillArt.active){
   const F=q.slot==='ultimate'&&q.unit?.key?cfg(q.unit.key):null;
   if(!F||F.kind!=='attached'||q.age<0||q.cancelled||q.age>=q.duration)continue;
   const f=SkillArt.frame(q),sp=(F.bind||[]).find(b=>b.frame===f);
   if(!sp)continue;
   const a=q.actor,face=q.facing||a.facing||1,sc=SkillMotion.scale(q);
   entities.push({y:a.y+30,draw:()=>{
    const im=SkillArt.cache.get(F.file);if(!im)return;
    const [w,h]=F.cell,[ax,ay]=F.anchor,ff=sp.fxFrame;
    ctx.save();ctx.imageSmoothingEnabled=true;
    ctx.translate(Math.round(a.x),Math.round(a.y));ctx.scale(face*sc,sc);
    ctx.drawImage(im,(ff%F.columns)*w,Math.floor(ff/F.columns)*h,w,h,-ax,-ay,w,h);
    ctx.restore();
   }});
  }
  for(const p of this.fx)entities.push({y:p.a.y+30,draw:()=>{
   const F=cfg(p.key),im=F&&SkillArt.cache.get(F.file);if(!im)return;
   const left=(F.range-p.dist)/F.speed,[w,h]=F.cell,[ax,ay]=F.anchor;
   let f;if(p.age<F.burstTime)f=F.burst[0];else if(p.age<F.burstTime*2)f=F.burst[1];else if(left<F.fadeTime)f=left<F.fadeTime/2?F.fade[1]:F.fade[0];else f=F.loop[0]+Math.floor(p.age*F.loopFps)%(F.loop[1]-F.loop[0]+1);
   const s=F.scale*p.sc;
   ctx.save();ctx.imageSmoothingEnabled=true;ctx.translate(Math.round(p.x),Math.round(p.y));ctx.scale(p.face*s,s);ctx.rotate(p.phi);
   ctx.drawImage(im,(f%F.columns)*w,Math.floor(f/F.columns)*h,w,h,-ax,-ay,w,h);ctx.restore();
   if(SkillMotion.debug&&p.geometry){const g=p.geometry;ctx.save();ctx.strokeStyle='#a6f1c8';ctx.setLineDash([3,3]);ctx.beginPath();ctx.ellipse(g.x,g.y,g.rx,g.ry,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
  }});
 }
};
const update=SkillArt.update,draw=SkillArt.draw,clear=SkillArt.clear,loaded=SkillArt.loaded,ensure=SkillArt.ensure;
// the projectile atlas is part of the form's readiness
SkillArt.loaded=function(key){const F=cfg(key);return loaded.call(this,key)&&(!F||this.cache.has(F.file));};
SkillArt.ensure=async function(key,...rest){const out=await ensure.call(this,key,...rest);const F=cfg(key);if(F)await this.image(F.file);return out;};
SkillArt.update=function(dt){update.call(this,dt);SusanooFx.update(dt)};
SkillArt.draw=function(entities){draw.call(this,entities);SusanooFx.draw(entities)};
SkillArt.clear=function(){clear.call(this);SusanooFx.clear()};
})();
