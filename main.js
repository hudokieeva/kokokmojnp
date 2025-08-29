// IsoTown — a tiny isometric city builder
(function(){
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let W=0,H=0;

  const MAP_W = 80, MAP_H = 80;
  const TILE_W = 64, TILE_H = 32;
  const ELEV_H = 16;
  const world = new Array(MAP_W*MAP_H).fill(0); // 0=grass,1=road,2=house,3=tree
  const meta  = new Array(MAP_W*MAP_H).fill(0);

  let camX = MAP_W*TILE_W/2, camY = 0, zoom = 1.0;
  let tool = 'road';
  let placing = false;
  let hoverTile = null;
  let keys = new Set();

  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  const hudTool = $('#hudTool');
  const hudPos  = $('#hudPos');
  const startBtn = $('#startBtn');
  const continueBtn = $('#continueBtn');
  const menu = $('#menu');
  const saveBtn = $('#saveBtn');
  const loadBtn = $('#loadBtn');
  const clearBtn = $('#clearBtn');

  function setTool(name){
    tool = name;
    hudTool.textContent = 'Tool: ' + name;
    $$('.tool').forEach(b=>b.classList.toggle('active', b.dataset.tool===name));
  }
  $$('.tool').forEach(b=>b.addEventListener('click', ()=>setTool(b.dataset.tool)));

  window.addEventListener('keydown', (e)=>{
    if(e.repeat) return;
    if(e.key==='r' || e.key==='R') setTool('road');
    if(e.key==='h' || e.key==='H') setTool('house');
    if(e.key==='t' || e.key==='T') setTool('tree');
    if(e.key==='b' || e.key==='B') setTool('bulldoze');
    if(e.key==='+' || e.key==='=') zoomAt(canvas.width/2, canvas.height/2, 1.1);
    if(e.key==='-' || e.key==='_') zoomAt(canvas.width/2, canvas.height/2, 1/1.1);
    if(e.key==='Escape') placing=false;
    keys.add(e.key);
  });
  window.addEventListener('keyup', (e)=>keys.delete(e.key));

  startBtn.addEventListener('click', ()=>{ newGame(); menu.classList.remove('show'); });
  continueBtn.addEventListener('click', ()=>{ if(!load()) alert('No save found.'); menu.classList.remove('show'); });

  saveBtn.addEventListener('click', ()=>save());
  loadBtn.addEventListener('click', ()=>{ if(!load()) alert('No save found.'); });
  clearBtn.addEventListener('click', ()=>{ localStorage.removeItem('isotown-save'); alert('Save cleared.'); });

  function newGame(){
    for(let i=0;i<world.length;i++){
      world[i]=0; meta[i]=0;
      if(Math.random()<0.04) world[i]=3; // trees
    }
    for(let x=35;x<45;x++) setTile(x,40,1);
    for(let x=36;x<44;x+=2) setTile(x,39,2);
    camX = MAP_W*TILE_W/2; camY = 0; zoom=1.0;
  }

  function save(){
    const data = {world,meta,camX,camY,zoom,ts:Date.now()};
    localStorage.setItem('isotown-save', JSON.stringify(data));
    alert('Saved!');
  }
  function load(){
    const raw = localStorage.getItem('isotown-save');
    if(!raw) return false;
    const data = JSON.parse(raw);
    for(let i=0;i<world.length;i++){ world[i]=data.world[i]||0; meta[i]=data.meta[i]||0; }
    camX = data.camX||camX; camY = data.camY||camY; zoom = data.zoom||zoom;
    return true;
  }

  function idx(x,y){ return y*MAP_W + x; }
  function inBounds(x,y){ return x>=0&&y>=0&&x<MAP_W&&y<MAP_H; }

  function toScreen(x,y,z=0){
    const sx = (x - y) * (TILE_W/2);
    const sy = (x + y) * (TILE_H/2) - z*ELEV_H;
    return [sx, sy];
  }
  function setTile(x,y,t){ if(inBounds(x,y)) world[idx(x,y)]=t; }
  function getTile(x,y){ return inBounds(x,y) ? world[idx(x,y)] : -1; }

  function resize(){
    const rectTop = 56, rectBottom = 28;
    canvas.width = window.innerWidth;
    canvas.height = Math.max(100, window.innerHeight - rectTop - rectBottom);
    W = canvas.width; H = canvas.height;
  }
  window.addEventListener('resize', resize);
  resize();

  canvas.addEventListener('contextmenu', e=>e.preventDefault());
  let mouse = {x:0,y:0, left:false, right:false, shift:false};
  canvas.addEventListener('mousemove', (e)=>{
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left);
    mouse.y = (e.clientY - rect.top);
    mouse.shift = e.shiftKey;
    hoverTile = screenToTile(mouse.x, mouse.y);
    if(mouse.left && placing && hoverTile) doPlace(hoverTile.x, hoverTile.y);
  });
  canvas.addEventListener('mousedown', (e)=>{
    if(e.button===0){ mouse.left=true; placing=true; if(hoverTile) doPlace(hoverTile.x, hoverTile.y); }
    if(e.button===2){ mouse.right=true; placing=false; }
  });
  canvas.addEventListener('mouseup', (e)=>{
    if(e.button===0) mouse.left=false;
    if(e.button===2) mouse.right=false;
  });
  canvas.addEventListener('wheel', (e)=>{
    const factor = e.deltaY>0 ? 1/1.1 : 1.1;
    zoomAt(mouse.x, mouse.y, factor);
  }, {passive:true});

  function screenToWorld(px,py){
    const wx = (px - W/2)/zoom + camX;
    const wy = (py - H/2)/zoom + camY;
    return [wx,wy];
  }
  function worldToScreen(wx,wy){
    const sx = (wx - camX)*zoom + W/2;
    const sy = (wy - camY)*zoom + H/2;
    return [sx,sy];
  }
  function screenToTile(px,py){
    const [wx,wy] = screenToWorld(px,py);
    const x = (wy/(TILE_H/2) + wx/(TILE_W/2)) / 2;
    const y = (wy/(TILE_H/2) - wx/(TILE_W/2)) / 2;
    const tx = Math.floor(x), ty = Math.floor(y);
    if(!inBounds(tx,ty)) return null;
    return {x:tx,y:ty};
  }

  function doPlace(x,y){
    if(!inBounds(x,y)) return;
    if(tool==='bulldoze'){ setTile(x,y,0); return; }
    if(tool==='road'){ setTile(x,y,1); }
    else if(tool==='house'){ setTile(x,y,2); }
    else if(tool==='tree'){ setTile(x,y,3); }
  }

  function updateCamera(dt){
    const speed = 600 * dt / zoom;
    if(keys.has('ArrowLeft')||keys.has('a')||keys.has('A')) camX -= speed;
    if(keys.has('ArrowRight')||keys.has('d')||keys.has('D')) camX += speed;
    if(keys.has('ArrowUp')||keys.has('w')||keys.has('W')) camY -= speed;
    if(keys.has('ArrowDown')||keys.has('s')||keys.has('S')) camY += speed;
  }

  function drawDiamond(wx,wy,fill,stroke){
    const [sx,sy] = worldToScreen(wx,wy);
    const hw = TILE_W/2*zoom, hh=TILE_H/2*zoom;
    ctx.beginPath();
    ctx.moveTo(sx,sy-hh);
    ctx.lineTo(sx+hw,sy);
    ctx.lineTo(sx,sy+hh);
    ctx.lineTo(sx-hw,sy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if(stroke){ ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  function drawTile(x,y,t){
    const [wx,wy] = toScreen(x,y,0);
    // base grass
    drawDiamond(wx,wy,'#214029','#17261b');
    if(t===1){
      drawDiamond(wx,wy,'#44454f','#2b2c36');
      drawRoadMarkings(x,y,wx,wy);
    } else if(t===2){
      drawDiamond(wx,wy,'#3a5a3e','#203522');
      drawHouse(wx,wy);
    } else if(t===3){
      drawDiamond(wx,wy,'#295233','#1c3523');
      drawTree(wx,wy);
    }
  }

  function drawRoadMarkings(x,y,wx,wy){
    const [sx,sy] = worldToScreen(wx,wy);
    const hw = TILE_W/2*zoom, hh=TILE_H/2*zoom;
    ctx.lineWidth = 2*zoom;
    ctx.strokeStyle = '#6b6d77';
    ctx.beginPath();
    ctx.moveTo(sx-hw*0.85, sy);
    ctx.lineTo(sx+hw*0.85, sy);
    ctx.moveTo(sx, sy-hh*0.85);
    ctx.lineTo(sx, sy+hh*0.85);
    ctx.stroke();
  }

  function drawHouse(wx,wy){
    const [sx,sy] = worldToScreen(wx,wy);
    const hw=TILE_W/2*zoom, hh=TILE_H/2*zoom, h=28*zoom;
    ctx.fillStyle = '#e4d7c7';
    ctx.strokeStyle = '#222';
    ctx.beginPath();
    ctx.moveTo(sx,sy);
    ctx.lineTo(sx+hw, sy-hh);
    ctx.lineTo(sx+hw, sy-hh-h);
    ctx.lineTo(sx, sy-h);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx,sy);
    ctx.lineTo(sx-hw, sy-hh);
    ctx.lineTo(sx-hw, sy-hh-h);
    ctx.lineTo(sx, sy-h);
    ctx.closePath(); ctx.fillStyle='#d9ccb9'; ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx, sy-h);
    ctx.lineTo(sx+hw, sy-hh-h);
    ctx.lineTo(sx, sy-2*hh-h);
    ctx.lineTo(sx-hw, sy-hh-h);
    ctx.closePath(); ctx.fillStyle='#8a3f3f'; ctx.fill(); ctx.stroke();
    ctx.fillStyle='#5b4a3a';
    ctx.fillRect(sx-4*zoom, sy-h-10*zoom, 8*zoom, 10*zoom);
  }

  function drawTree(wx,wy){
    const [sx,sy] = worldToScreen(wx,wy);
    const r = 10*zoom;
    ctx.fillStyle='#2e7d4a';
    ctx.beginPath(); ctx.arc(sx, sy-10*zoom, r, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx-8*zoom, sy-4*zoom, r*0.85, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx+8*zoom, sy-4*zoom, r*0.85, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle='#5a3b1e';
    ctx.fillRect(sx-2*zoom, sy-2*zoom, 4*zoom, 6*zoom);
  }

  function drawGrid(){
    const corners = [
      screenToTile(0,0), screenToTile(W,0),
      screenToTile(0,H), screenToTile(W,H)
    ].filter(Boolean);
    let minx=0,miny=0,maxx=MAP_W-1,maxy=MAP_H-1, margin=3;
    for(const c of corners){
      minx=Math.min(minx,c.x-margin); miny=Math.min(miny,c.y-margin);
      maxx=Math.max(maxx,c.x+margin); maxy=Math.max(maxy,c.y+margin);
    }
    minx=Math.max(0,minx); miny=Math.max(0,miny);
    maxx=Math.min(MAP_W-1,maxx); maxy=Math.min(MAP_H-1,maxy);
    for(let y=miny;y<=maxy;y++){
      for(let x=minx;x<=maxx;x++){
        drawTile(x,y, getTile(x,y));
      }
    }
  }

  function drawHover(){
    if(!hoverTile) return;
    const {x,y} = hoverTile;
    const [wx,wy] = toScreen(x,y,0);
    const [sx,sy] = worldToScreen(wx,wy);
    const hw=TILE_W/2*zoom, hh=TILE_H/2*zoom;
    ctx.beginPath();
    ctx.moveTo(sx,sy-hh);
    ctx.lineTo(sx+hw,sy);
    ctx.lineTo(sx,sy+hh);
    ctx.lineTo(sx-hw,sy);
    ctx.closePath();
    ctx.strokeStyle = tool==='bulldoze' ? '#ff6b6b' : '#7bd389';
    ctx.lineWidth = 2*zoom;
    ctx.stroke();
    hudPos.textContent = `Tile: ${x}, ${y}`;
  }

  let last=performance.now();
  function frame(now){
    const dt = Math.min(0.033, (now-last)/1000); last=now;
    updateCamera(dt);
    ctx.clearRect(0,0,W,H);
    drawGrid();
    drawHover();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  setTool('road');
  if(localStorage.getItem('isotown-save')){
    // show menu with continue
  }else{
    newGame();
    document.getElementById('menu').classList.remove('show'); // auto-start
  }
})();