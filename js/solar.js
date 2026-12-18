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
function createWorkshop(){
const T=THREE,scene=new T.Scene(),camera=new T.OrthographicCamera(-64,64,64,-64,1,500)
camera.position.set(0,158,122);camera.lookAt(0,0,0)
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
renderer.setSize(256,256)
const light=(x,y,z,intensity,tint)=>{let l=new T.DirectionalLight(tint,intensity);l.position.set(x,y,z);scene.add(l)}
scene.add(new T.HemisphereLight(0xfff7ee,0x7c869e,.67))
light(-3,7,3,1.7,0xffebcb);light(2,3,-5,2.5,0xbceaff);light(4,1,2,.69,0xffd6a4)
function metal(color,specular=0xfff4d5,shininess=36){return new T.MeshPhongMaterial({color,specular,shininess})}
const white=metal(0xe2d7c6,0xffffff,24),gold=metal(0xd28a29,0xffedaa,19),brass=metal(0x996020),black=metal(0x202535,0x8eaacb),steel=metal(0x475365),hole=metal(0x090d15,0x202635),blue=new T.MeshBasicMaterial({color:0x38ebff})
const cache=[]
const frames=new Map();function build(rocket,lvl){
const root=new T.Group(),head=new T.Group(),gun=new T.Group()
root.add(head);head.add(gun);head.position.y=rocket?22:15;gun.rotation.z=rocket?.31:.035
function add(parent,g,m,x,y,z){const o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o}
function cyl(p,m,x,y,z,r,len,axis='x',rt=r){
let o=add(p,new T.CylinderGeometry(rt,r,len,32),m,x,y,z)
if(axis==='x')o.rotation.z=-Math.PI/2
if(axis==='z')o.rotation.x=Math.PI/2
return o}
function box(p,m,x,y,z,a,b,d){return add(p,new T.BoxGeometry(a,b,d),m,x,y,z)}
function armor(p,m,pts,z,depth,b=.55){
let shape=new T.Shape(pts.map(v=>new T.Vector2(...v)))
add(p,new T.ExtrudeGeometry(shape,{depth,bevelSegments:2,bevelThickness:b,bevelSize:b,curveSegments:3}),m,0,0,z-depth/2)}
for(let [y,r,h,m] of [[0,22,4,brass],[2,21,2,white],[4,19,3,black],[6,17,2,gold],[8,15,3,steel],[10,14,2,black]])cyl(root,m,0,y,0,r,h,'y')
for(let j=0;j<12;j++){let a=j*Math.PI/6;let o=box(root,j%3?gold:blue,18*Math.cos(a),4,18*Math.sin(a),2,1.5,4);o.rotation.y=-a}
const n=lvl+1
if(rocket){
const stride=[13,11.8,10.8][lvl],r=stride*.48,w=n*stride/2
for(let j of [-1,1]){
armor(head,brass,[[-14,-13],[-5,-16],[7,-15],[2,1],[-9,2]],j*(w+1),3)
armor(gun,black,[[-24,1],[-16,10],[9,10],[17,4],[17,-6],[5,-10],[-17,-8]],j*w,3)
armor(gun,white,[[-23,1],[-15,10],[-8,11],[16,8],[17,3],[2,2],[-7,-4],[-17,-5]],j*(w+2),3)
armor(gun,gold,[[-6,-6],[4,1],[17,1],[17,-1],[5,-2],[-2,-7]],j*(w+3),2)
armor(gun,white,[[-2,-8],[6,-3],[16,-3],[16,-7]],j*(w+2),3)
for(let [radius,m,k] of [[6,black,4],[5,gold,5],[3.8,brass,6],[3.1,gold,7]])cyl(gun,m,-13,0,j*(w+k),radius,2,'z')
}
for(let i=0;i<n;i++){
let z=(i-lvl/2)*stride
for(let sign of [-1,1]){
let y=sign*r
for(let [x,rad,d,m] of [[0,r,38,steel],[-15,r+.32,3,gold],[4,r+.24,3,brass],[17,r+.35,6,white],[20,r+.5,2,gold],[21.1,r*.8,.5,hole],[21.5,r*.55,.4,black],[21.8,r*.45,.3,hole],[-19,r*.85,2,brass]])cyl(gun,m,x,y,z,rad,d)}
let y=2*r+.7
cyl(gun,black,-3,y,z,3.5,23)
for(let x of [-12,1,6])cyl(gun,gold,x,y,z,3.85,2.6)
cyl(gun,gold,11,y,z,3.2,8,'x',.16)
}
}else{
let w=13+lvl*3.4
cyl(gun,black,-3,0,0,15,13,'y')
box(gun,black,-2,3,0,22,8,11)
for(let x of [-6,-2,2])box(gun,blue,x,7.1,0,1.6,.4,7)
for(let j of [-1,1]){
const z=j*(w-4)
armor(gun,gold,[[-21,-1],[-16,7],[-9,10],[6,10],[14,6],[14,-4],[2,-8],[-14,-7]],z,10)
armor(gun,white,[[-21,0],[-16,8],[-9,11],[5,11],[12,7],[12,4],[-7,5],[-13,1],[-16,-5]],z,8.6)
armor(gun,black,[[-12,-2],[-6,3],[10,3],[10,-4],[-5,-6]],z+j*4,2)
for(let i=0;i<n;i++){
let v=z+(i-lvl/2)*6.3,r=[4.2,3,2.65][lvl]
for(let [x,rad,len,m] of [[14,r+1,13,brass],[14,r+.8,10,gold],[28,r,23,black],[21,r+.32,3,gold],[39,r+.52,6,gold],[40,r+.65,1,white],[42.4,r*.76,1,hole]])cyl(gun,m,x,0,v,rad,len)
box(gun,blue,29,r,v,10,.38,1.25)
}}
armor(gun,white,[[-22,-3],[-21,3],[-17,6],[-14,2],[-15,-4]],0,14)
}
return {root,head,gun}}
let active
return function(c,a,rocket,level,kick){
const id=level+(rocket?3:0),model=cache[id] ||= build(rocket,level)
if(model!==active){if(active)scene.remove(active.root);scene.add(model.root);active=model}
const yaw=Math.round(a*180/Math.PI),push=Math.round(Math.min(1,kick)*4),key=id+":"+yaw+":"+push;let frame=frames.get(key);if(!frame){model.head.rotation.y=-yaw*Math.PI/180;model.gun.position.x=-push
renderer.render(scene,camera)
frame=document.createElement("canvas");frame.width=frame.height=256;frame.getContext("2d").drawImage(renderer.domElement,0,0);if(frames.size>=96)frames.delete(frames.keys().next().value);frames.set(key,frame)}c.drawImage(frame,-76,-76,152,152)
}}
let renderMount
function turret(c,x,y,a,rocket,t,level,recoil){
c.save();c.translate(x,y);c.imageSmoothingEnabled=true
c.drawImage(atlas,540,559,420,404,-48,-47,96,92)
const kick=recoil??Math.exp(-(t%(rocket?1.7:.32))*(rocket?9:26))
c.save();c.translate(3,3);c.scale(1,.8);c.rotate(a);c.fillStyle='#07102088';c.beginPath();c.ellipse(2,0,26,17,0,0,7);c.fill();c.restore()
renderMount ||= createWorkshop()
c.translate(0,-3);renderMount(c,a,rocket,level,kick)
c.restore()
}

  S.tower = function(ctx,type,level,angle,x,y,recoil=0) {
    if(type==='hammer'||type==='vulcan')return turret(ctx,x,y,angle,type==='hammer',0,level,recoil);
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
  function script(src) {
    return new Promise((resolve,reject)=>{
      const el=document.createElement('script');
      el.onload=resolve; el.onerror=reject; el.src=src;
      document.head.appendChild(el);
    });
  }
  async function prepare(){
    await Promise.all([window.THREE || script('js/three.min.js'), S.clips || script('js/reef-sounds.js')]);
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
