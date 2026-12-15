/* Solar Reef. Only art and presentation change. All route and combat data
   continue to come from the active stage and its existing enemy definitions. */
(function (G, Art, C) {
  'use strict';
  const {mk, glow} = Art.util;
  const TAU = 2 * Math.PI;
  const key = 'starfall.visualStyle';
  const machines = {
    crawler: ['Blade Hound',0,0], mauler: ['Ember Hound',0,34],
    hellhound: ['Volt Hound',0,-37], razor: ['Razor Jet',3,0],
    brute: ['Siege Walker',1,0], reaver: ['Split Walker',1,-46],
    vesper: ['Manta',2,0], wraith: ['Phase Jet',2,-85], dreadwing: ['Iron Wing',2,32],
    behemoth: ['Atlas Tank',4,0], bonetyrant: ['Titan Walker',4,-65],
    leviathan: ['Dread Carrier',5,0], dreadmatriarch: ['Apex Carrier',5,40]
  };
  const zones = {
    kestrel: ['Sunlit coast', 'Autonomous machines have breached the sea wall. Hold the causeway and protect the solar core above the reef.', 'Blade Hounds lead the column. Watch for Mantas flying over the bends.'],
    emberfall: ['Copper sunset', 'The last sunlight hits Emberfall as a machine fleet crosses the western channel. Keep the foundry online until the fleet retreats.', 'Ember Hounds resist freezing. Iron Wings and an Apex Carrier follow.'],
    sable: ['Midnight tide', 'Under cover of darkness, stealth aircraft are crossing Sable Reach. Guard the western core as the tide turns.', 'Phase Jets fade under fire. Split Walkers release fast Razor Jets.']
  };
  const S = G.reef = {active:false, zones, machines};
  S.name = def => S.active ? machines[def.id][0] : def.name;
  S.message = text => {
    if (!S.active || !text) return text;
    for (const [id,[label]] of Object.entries(machines)) {
      const {name,short} = C.ENEMIES[id];
      text = text.replaceAll(name,label).replaceAll(name.toUpperCase(),label.toUpperCase())
        .replace(new RegExp('\\b'+short+'(S?)\\b','g'),label.toUpperCase()+'$1');
    }
    return text.replace(/apex organism/gi,'APEX MACHINE').replace(/brood rupture/gi,'Drone release').replace('SLAIN','DOWN');
  };
  function shadow(ctx, blur=9, height=9) {
    ctx.shadowColor = '#011320b0';
    ctx.shadowOffsetX = height*.55;
    ctx.shadowOffsetY = height;
    ctx.shadowBlur = blur;
  }
  // Raised segmented causeway. Use exactly the same spline as the simulation.
  function road(ctx, stage) {
    const points = G.routeSamples(stage);
    const lane = new Path2D();
    for (const [x,y] of points) lane.lineTo(x,y);
    const surface = ctx.createLinearGradient(0,0,500,C.MAP_H);
    ['#514f55','#383d49','#2e3541','#454450','#383c46'].forEach((c,i)=>surface.addColorStop(i/4,c));
    function stroke(width, color, dash=[], offset=0) {
      ctx.lineWidth=width;
      ctx.strokeStyle=color;
      ctx.setLineDash(dash);
      ctx.lineDashOffset=offset;
      ctx.stroke(lane);
    }
    ctx.save();
    ctx.lineJoin='round';
    ctx.save();
    ctx.translate(0,13);
    shadow(ctx,16,12);
    stroke(104,'#1b2430');
    ctx.shadowColor='transparent';
    stroke(102,'#635046',[15,3]);
    ctx.restore();
    stroke(106,'#4e4038');
    stroke(103,'#b28a62');
    stroke(101,'#ffe7c9',[24,1.6]);
    stroke(99,'#f2b854',[12,116]);
    stroke(93,'#bd8851');
    stroke(90,surface);
    stroke(89,'#20202b8a',[1.2,32]);
    stroke(88,'#fff5dd30',[.7,32.5],-1.2);
    for (const side of [-1,1]) {
      for (const [dist,color,w] of [[40,'#ffba52',1.15],[23,'#1e243255',1],[2,'#eeba63',1.3]]) {
        ctx.beginPath();
        points.forEach(([x,y],i)=>{
          const a=points[Math.max(0,i-1)], b=points[Math.min(points.length-1,i+1)];
          const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
          ctx.lineTo(x-side*dist*Math.sin(angle),y+side*dist*Math.cos(angle));
        });
        ctx.setLineDash(dist===40?[32,5]:dist===2?[18,62]:[]);
        ctx.strokeStyle=color; ctx.lineWidth=w; ctx.stroke();
      }
    }
    ctx.restore();
  }
  function landscape(stage,sea,atlas,core) {
    const bg=mk(C.MAP_W,C.MAP_H), ctx=bg.getContext('2d');
    const night=stage.id==='sable', dusk=stage.id==='emberfall';
    ctx.save();
    if(night){ctx.translate(bg.width,0);ctx.scale(-1,1);}
    if(dusk){ctx.translate(-90,-15);ctx.scale(1.12,1.12);}
    ctx.drawImage(sea,0,0,bg.width,bg.height);
    ctx.restore();
    if (night || dusk) {
      const g=ctx.createLinearGradient(0,0,bg.width,bg.height);
      g.addColorStop(0,night?'#121446c7':'#ff8c3f88');
      g.addColorStop(.55,night?'#031d4e9a':'#a1333642');
      g.addColorStop(1,night?'#380f63a1':'#341c3a96');
      ctx.fillStyle=g;ctx.fillRect(0,0,bg.width,bg.height);
    }
    road(ctx,stage);
    ctx.save();
    shadow(ctx);
    for(const {x,y} of stage.pads) {
      ctx.drawImage(atlas,540,559,420,404,x-48,y-47,96,92);
    }
    ctx.restore();
    return {background:bg,core};
  }
  // Turrets use a stationary socket and a separately pivoted upper assembly.
  let atlas;
  const crops = {
    vulcan:[36,72,462,392,221,302], hammer:[590,57,360,402,765,306],
    prism:[1080,0,402,469,1280,305], cryo:[88,512,367,464,271,810]
  };
  S.tower = function(ctx,type,level,angle,x,y,recoil=0) {
    const [sx,sy,w,h,cx,cy]=crops[type];
    ctx.save();ctx.translate(x,y);ctx.imageSmoothingEnabled=true;
    const scale=.214+.014*level;
    ctx.scale(scale,scale);
    if(type==='vulcan'||type==='hammer') {
      ctx.drawImage(atlas,540,559,420,404,-203,-201,406,399);
      ctx.save();
      ctx.translate(0,-20);
      ctx.rotate(angle);
      ctx.translate(-recoil*8,0);
      shadow(ctx,3,4);
      if(type==='vulcan') {
        ctx.drawImage(atlas,67,83,425,197,-153,-103,425,197);
      } else {
        ctx.drawImage(atlas,596,57,345,216,-149,-108,345,216);
      }
      ctx.restore();
    } else {
      shadow(ctx,6,5);
      ctx.drawImage(atlas,sx,sy,w,h,sx-cx,sy-cy,w,h);
    }
    ctx.restore();
    if (level>0) {
      ctx.save();ctx.translate(x,y+32);
      ctx.fillStyle='#102330';ctx.fillRect(-14,-5,28,10);
      ctx.fillStyle='#ffda83';
      for(let i=0;i<=level;i++) ctx.fillRect((i-level/2)*7-2,-3,4,6);
      ctx.restore();
    }
  };
  // Leg masks in local atlas coordinates. Rotate each limb around its joint,
  // keeping the chassis rigid. Aircraft have independent running lights.
  const joints = {
    0:[[217,270,[[0,271],[179,253],[242,255],[242,512],[0,512]]],
       [326,272,[[285,255],[355,255],[512,301],[512,512],[281,512]]]],
    1:[[136,145,[[0,0],[170,0],[176,149],[100,205],[0,244]]],
       [357,146,[[330,0],[512,0],[512,227],[403,209],[337,152]]],
       [144,320,[[0,242],[146,274],[188,350],[154,512],[0,512]]],
       [348,310,[[359,253],[512,235],[512,512],[290,512],[331,341]]]],
    3:[[214,185,[[0,0],[265,0],[252,196],[0,176]]],
       [334,180,[[262,0],[512,0],[512,190],[314,187]]],
       [211,265,[[0,282],[224,251],[273,512],[0,512]]],
       [337,260,[[313,249],[512,262],[512,512],[301,512]]]],
    4:[]
  };
  for(const x of [130,254,378]) for(const side of [-1,1]){
    const y=side<0?108:340, end=side<0?0:512;
    joints[4].push([x,y,[[x-58,y],[x+58,y],[x+58,end],[x-58,end]]]);
  }
  function machineSheet(id,bots) {
    const [,index,hue]=machines[id], cell=C.ENEMIES[id].cell;
    const tile=mk(512,512), c=tile.getContext('2d');
    c.filter='hue-rotate('+hue+'deg)';
    c.drawImage(bots,(index%3)*512,Math.floor(index/3)*512,512,512,0,0,512,512);
    const limbs=(joints[index]||[]).map(([x,y,vertices])=>{
      const path=new Path2D();
      for(const [vx,vy] of vertices)path.lineTo(vx,vy);
      path.closePath();return {x,y,path};
    });
    const body=mk(512,512), b=body.getContext('2d');
    b.drawImage(tile,0,0);
    b.globalCompositeOperation='destination-out';
    for(const limb of limbs)b.fill(limb.path);
    return Art._makeSheet(cell,10,(ctx,size,f)=>{
      const t=f*TAU/10;
      ctx.translate(size/2,size/2);
      const scale=size/535;
      ctx.scale(scale,scale);
      ctx.translate(-256,-[254,245,242,232,232,225][index]);
      limbs.forEach(({x,y,path},i)=>{
        const side=y>240?1:-1;
        const phase=index===4?Math.floor(i/2)*2.09+(i%2)*Math.PI:i*Math.PI;
        ctx.save();ctx.translate(x,y);
        ctx.rotate(side*Math.sin(t+phase)*(index===0 ? .28 : .16));
        ctx.translate(-x,-y);ctx.clip(path);ctx.drawImage(tile,0,0);ctx.restore();
      });
      ctx.drawImage(body,0,0);
      ctx.globalCompositeOperation='lighter';
      const [x,y]=[[414,236],[279,231],[270,235],[290,231],[228,223],[267,217]][index];
      glow(ctx,x,y,45+15*Math.sin(t),'rgba(255,85,35,.65)','rgba(255,32,0,0)');
      if(index===2||index===5) {
        for(const dy of [-1,1])glow(ctx,index===2?142:79,y+dy*(index===2?121:65),35+15*Math.cos(t),'#ff684c','rgba(255,20,0,0)');
      }
    });
  }
  async function load(file) {
    const img=new Image();
    img.src='solar/'+file+'.webp';
    await img.decode();
    return img;
  }
  async function prepare(){
    const [sea,assets,bots]=await Promise.all(['sea','atlas','bots'].map(load));
    atlas=assets;
    const core=Art._makeStill(240,ctx=>{
      shadow(ctx,12,12);
      ctx.drawImage(atlas,1024,512,512,512,18,6,204,204);
    });
    const stages={},sheets={};
    for(const stage of Object.values(C.STAGES))stages[stage.id]=landscape(stage,sea,atlas,core);
    for(const id of C.ENEMY_ORDER)sheets[id]=machineSheet(id,bots);
    return {stages,sheets};
  }
  let original, loading;
  S.install = function(refresh) {
    original={stages:Art.stages,sheets:Art.sheets};
    const controls=document.querySelectorAll('[data-style]');
    async function select(solar) {
      if (S.active===solar) return;
      controls.forEach(el=>el.disabled=true);
      document.body.classList.add('style-pending');
      try {
        const art=solar ? await (loading ||= prepare()) : original;
        document.querySelectorAll('.style-choice').forEach(el=>el.removeAttribute('title'));
        Object.assign(Art,art);
        S.active=solar;
        document.body.classList.toggle('solar',solar);
        controls.forEach(el=>el.setAttribute('aria-pressed',String((el.dataset.style==='solar')===solar)));
        refresh();
        try {localStorage.setItem(key,solar?'solar':'classic');}catch{}
      } catch(err) {
        Object.assign(Art,original);
        S.active=false;
        document.body.classList.remove("solar");
        controls.forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.style==="classic")));
        loading=null;
        console.error(err);
        document.querySelectorAll('.style-choice').forEach(el=>el.setAttribute('title','Solar Reef failed to load. Check the solar folder and try again.'));
        window.alert('Could not load Solar Reef. Check that the solar folder is available and retry.');
      } finally {
        controls.forEach(el=>el.disabled=false);
        document.body.classList.remove('style-pending');
      }
    }
    controls.forEach(el=>el.addEventListener('click',()=>{
      el.blur();
      select(el.dataset.style==='solar');
    }));
    try {if(localStorage.getItem(key)==='solar')select(true);}catch{}
  };
})(window.G,window.Art,window.SF_CONFIG);
