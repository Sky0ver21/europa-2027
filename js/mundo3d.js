/* ===========================================================
   EUROPA 2027 — mundo 3D REAL do local do passeio
   MapLibre GL + satélite real (Esri) + prédios 3D reais
   (alturas do OpenFreeMap) + relevo real (Terrarium).
   Nos 8 ícones: MONUMENTO modelado à mão (Three.js) encaixado
   sobre o mapa real, com medidas reais. Sem chave.
   API: window.Mundo3D.montar(passeio) / .estacao(e) / .parar()
   =========================================================== */
(function(){
const SAT='https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const DEM='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const OFM='https://tiles.openfreemap.org/planet';
let map=null, orbita=null, vivo=false, estAtual='primavera', timers=[];

// ---- estado do monumento 3D (Three.js na camada custom) ----
let mon={ id:null, grupo:null, scene:null, cam:null, renderer:null, dir:null, hemi:null,
          transform:null, t0:0, lng:0, lat:0, view:null, layerOn:false };

const MOOD={
  primavera:{sky:'#bcd9ea',horiz:'#ece6cf',fog:'#e0e8df',luz:'#fff3d4',azim:120,pol:58,int:.5, sol:0xfff0cf,solI:2.1,hemiI:1.05,dir:[-70,150,110]},
  verao:    {sky:'#a7d2ec',horiz:'#f3edd9',fog:'#e8efe8',luz:'#fff8e8',azim:175,pol:78,int:.62,sol:0xfff6e2,solI:2.5,hemiI:1.2, dir:[20,210,60]},
  outono:   {sky:'#d7c79b',horiz:'#f0dcad',fog:'#eddcc0',luz:'#ffce84',azim:238,pol:38,int:.46,sol:0xffcf86,solI:1.8,hemiI:0.9, dir:[120,120,-40]}
};

function estilo(){
  const _e = {
    version:8,
    sources:{
      sat:{type:'raster',tiles:[SAT],tileSize:256,maxzoom:19,attribution:'Imagem © Esri, Maxar, Earthstar'},
      dem:{type:'raster-dem',tiles:[DEM],tileSize:256,maxzoom:14,encoding:'terrarium'},
      ofm:{type:'vector',url:OFM,attribution:'© OpenStreetMap · OpenFreeMap'}
    },
    layers:[
      {id:'bg',type:'background',paint:{'background-color':'#c9ddec'}},
      {id:'sat',type:'raster',source:'sat',paint:{'raster-saturation':-0.04,'raster-contrast':0.04}},
      {id:'predios',type:'fill-extrusion',source:'ofm','source-layer':'building',minzoom:13,
        filter:['all',['!=',['get','hide_3d'],true]],
        paint:{
          'fill-extrusion-color':['interpolate',['linear'],
            ['coalesce',['to-number',['get','render_height']],8],
            0,'#efe9dd', 25,'#e6dfce', 80,'#d9d0bc', 200,'#cabfa8'],
          'fill-extrusion-height':['coalesce',['to-number',['get','render_height']],8],
          'fill-extrusion-base':['coalesce',['to-number',['get','render_min_height']],0],
          'fill-extrusion-opacity':0.96,
          'fill-extrusion-vertical-gradient':true
        }}
    ],
    terrain:{source:'dem',exaggeration:1.2},
    light:{anchor:'map',color:'#fff3d4',intensity:0.5,position:[1.4,120,58]}
  };
  return _e;
}

// esconde prédios do OSM que brigariam com o modelo:
// os muito altos (torres-marco do OSM, ex.: Eiffel 300m) + os bem em cima do monumento.
function esconderPrediosPerto(lng,lat,metros,maxAlt){
  if(!map||!map.getLayer('predios'))return;
  try{ map.setFilter('predios',['all',
     ['!=',['get','hide_3d'],true],
     ['<',['coalesce',['to-number',['get','render_height']],8], (maxAlt||70)]
  ]); }catch(_){}
}
function restaurarPredios(){
  if(map&&map.getLayer('predios')){ try{ map.setFilter('predios',['all',['!=',['get','hide_3d'],true]]); }catch(_){} }
}

function aplicarMood(e){
  if(!map)return;
  const m=MOOD[e]||MOOD.primavera;
  try{map.setLight({anchor:'map',color:m.luz,intensity:m.int,position:[1.4,m.azim,m.pol]});}catch(_){}
  try{ if(map.setSky) map.setSky({
      'sky-color':m.sky,'horizon-color':m.horiz,'fog-color':m.fog,
      'sky-horizon-blend':0.6,'horizon-fog-blend':0.6,'fog-ground-blend':0.35,'atmosphere-blend':0.5
  }); }catch(_){}
  // luzes do monumento Three.js
  if(mon.dir){ mon.dir.color.setHex(m.sol); mon.dir.intensity=m.solI; mon.dir.position.set(m.dir[0],m.dir[1],m.dir[2]); }
  if(mon.hemi){ mon.hemi.intensity=m.hemiI; }
  const el=document.getElementById('modal-mini');
  if(el) el.style.background='linear-gradient(180deg,'+m.sky+' 0%,'+m.horiz+' 70%)';
}

/* ---------- ambiente procedural p/ reflexos (metais) ---------- */
function envGradiente(renderer){
  try{
    const cv=document.createElement('canvas'); cv.width=16; cv.height=64;
    const ctx=cv.getContext('2d'); const g=ctx.createLinearGradient(0,0,0,64);
    g.addColorStop(0,'#cfe4f2'); g.addColorStop(0.55,'#eef0e8'); g.addColorStop(1,'#8f8a7d');
    ctx.fillStyle=g; ctx.fillRect(0,0,16,64);
    const tex=new THREE.CanvasTexture(cv); tex.mapping=THREE.EquirectangularReflectionMapping;
    const pmrem=new THREE.PMREMGenerator(renderer); pmrem.compileEquirectangularShader();
    const env=pmrem.fromEquirectangular(tex).texture; tex.dispose(); pmrem.dispose(); return env;
  }catch(_){ return null; }
}

/* ---------- camada custom do monumento ---------- */
function recalcElev(){
  if(!mon.transform||!map)return;
  let elev=0; try{ elev=map.queryTerrainElevation([mon.lng,mon.lat])||0; }catch(_){}
  const merc=maplibregl.MercatorCoordinate.fromLngLat([mon.lng,mon.lat],elev);
  mon.transform.x=merc.x; mon.transform.y=merc.y; mon.transform.z=merc.z;
}

function addMonumento(p){
  if(!window.THREE||!window.Monumentos3D||!p.landmark3d||!Monumentos3D.suportado(p.landmark3d)) return false;
  const grupo=Monumentos3D.construir(p.landmark3d); if(!grupo) return false;
  mon.id=p.landmark3d; mon.grupo=grupo; mon.view=Monumentos3D.view(p.landmark3d)||{};
  mon.lng=p.coord[1]; mon.lat=p.coord[0];
  let elev=0; try{ elev=map.queryTerrainElevation([mon.lng,mon.lat])||0; }catch(_){}
  const merc=maplibregl.MercatorCoordinate.fromLngLat([mon.lng,mon.lat],elev);
  mon.transform={ x:merc.x,y:merc.y,z:merc.z, scale:merc.meterInMercatorCoordinateUnits(),
                  rot:((mon.view.orient||0)*Math.PI/180) };
  esconderPrediosPerto(mon.lng,mon.lat,(mon.view.raio||150),(mon.view.escondeAlt||70));
  const layer={
    id:'monumento-3d', type:'custom', renderingMode:'3d',
    onAdd(m,gl){
      mon.cam=new THREE.Camera();
      mon.scene=new THREE.Scene();
      mon.hemi=new THREE.HemisphereLight(0xdfeaf2,0x8d8268,1.05); mon.scene.add(mon.hemi);
      mon.dir=new THREE.DirectionalLight(0xfff0cf,2.1); mon.dir.position.set(-70,150,110); mon.scene.add(mon.dir);
      mon.scene.add(grupo);
      mon.renderer=new THREE.WebGLRenderer({canvas:m.getCanvas(),context:gl,antialias:true});
      mon.renderer.autoClear=false; mon.renderer.outputColorSpace=THREE.SRGBColorSpace;
      const env=envGradiente(mon.renderer); if(env) mon.scene.environment=env;
      mon.t0=performance.now();
    },
    render(gl,arg){
      if(!mon.transform||!mon.renderer)return;
      const T=mon.transform;
      // acompanha a elevação real do terreno (ex.: Acrópole ~150m) a cada frame
      let elev=0; try{ elev=map.queryTerrainElevation([mon.lng,mon.lat])||0; }catch(_){}
      const merc=maplibregl.MercatorCoordinate.fromLngLat([mon.lng,mon.lat],elev);
      T.x=merc.x; T.y=merc.y; T.z=merc.z; T.scale=merc.meterInMercatorCoordinateUnits();
      // MapLibre v4: a matriz correta vem em args.defaultProjectionData.mainMatrix
      const raw=(arg&&arg.defaultProjectionData&&arg.defaultProjectionData.mainMatrix)?arg.defaultProjectionData.mainMatrix:arg;
      const rotX=new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(1,0,0),Math.PI/2);
      // orient gira o modelo em torno do EIXO VERTICAL (Y, model up), antes do rotX que leva Y->cima do mapa
      const rotY=new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(0,1,0),T.rot);
      const m=new THREE.Matrix4().fromArray(raw);
      const l=new THREE.Matrix4()
        .makeTranslation(T.x,T.y,T.z)
        .scale(new THREE.Vector3(T.scale,-T.scale,T.scale))
        .multiply(rotX).multiply(rotY);
      mon.cam.projectionMatrix=m.multiply(l);
      mon.renderer.resetState();
      try{ Monumentos3D.animar(mon.id,grupo,(performance.now()-mon.t0)/1000); }catch(_){}
      mon.renderer.render(mon.scene,mon.cam);
      map.triggerRepaint();
    }
  };
  try{ map.addLayer(layer); mon.layerOn=true; }catch(e){ return false; }
  map.on('idle',recalcElev);
  return true;
}

function removerMonumento(){
  if(map){
    map.off('idle',recalcElev);
    if(mon.layerOn&&map.getLayer('monumento-3d')){ try{map.removeLayer('monumento-3d');}catch(_){} }
    restaurarPredios();
  }
  if(mon.grupo){ mon.grupo.traverse(o=>{ if(o.geometry)o.geometry.dispose&&o.geometry.dispose(); }); }
  if(mon.scene&&mon.scene.environment){ try{mon.scene.environment.dispose();}catch(_){} }
  mon={ id:null,grupo:null,scene:null,cam:null,renderer:null,dir:null,hemi:null,transform:null,t0:0,lng:0,lat:0,view:null,layerOn:false };
}

function iniciarOrbita(){
  if(orbita||!vivo)return;
  const passo=()=>{
    if(!vivo||!map){orbita=null;return;}
    try{ map.setBearing((map.getBearing()+0.05)%360); }catch(_){}
    orbita=requestAnimationFrame(passo);
  };
  orbita=requestAnimationFrame(passo);
}

window.Mundo3D={
  montar(p){
    const el=document.getElementById('modal-mini');
    if(!el||!window.maplibregl||!p||!p.coord) return false;
    this.parar();
    el.innerHTML='';
    const lat=p.coord[0], lng=p.coord[1];
    const temModelo = !!(window.Monumentos3D && p.landmark3d && Monumentos3D.suportado(p.landmark3d));
    const vw = temModelo ? (Monumentos3D.view(p.landmark3d)||{}) : {};
    const alvoZoom = temModelo ? (vw.zoom||16.6) : (p.zoom3d||17);
    const alvoPitch= temModelo ? (vw.pitch||62) : 66;
    const alvoBear = temModelo ? (vw.bearing||-28) : -28;
    const snap = location.search.indexOf('snap')>=0;
    try{
      map=new maplibregl.Map({
        container:el, style:estilo(),
        center:[lng,lat], zoom: snap?alvoZoom:4.3, pitch: snap?alvoPitch:0, bearing: snap?alvoBear:0,
        attributionControl:false, antialias:true, maxPitch:75, dragRotate:true
      });
    }catch(e){ return false; }
    vivo=true;
    const carregando=document.createElement('div');
    carregando.className='mundo-load';
    carregando.textContent='voando até '+(p.cidade||'o local')+'…';
    el.appendChild(carregando);
    const tiraLoad=()=>{ if(carregando){carregando.classList.add('sai'); setTimeout(()=>{try{carregando.remove();}catch(_){}},700);} };
    map.once('idle',tiraLoad);
    timers.push(setTimeout(tiraLoad,8000));
    if(!temModelo){ try{ new maplibregl.Marker({color:'#a6442f'}).setLngLat([lng,lat]).addTo(map); }catch(_){} }
    map.addControl(new maplibregl.AttributionControl({compact:true}));
    map.addControl(new maplibregl.NavigationControl({showCompass:true,visualizePitch:true}),'bottom-right');
    // dispara quando o ESTILO está pronto (não espera os tiles de relevo, que podem demorar)
    let iniciado=false;
    const aoPronto=()=>{
      if(iniciado||!vivo||!map) return;
      if(!map.isStyleLoaded()){ timers.push(setTimeout(aoPronto,120)); return; }
      iniciado=true;
      aplicarMood(estAtual);
      if(temModelo) addMonumento(p);
      aplicarMood(estAtual); // reaplica p/ pegar luzes do monumento
      if(snap){
        map.jumpTo({center:[lng,lat],zoom:alvoZoom,pitch:alvoPitch,bearing:alvoBear});
        timers.push(setTimeout(()=>{ if(vivo){recalcElev(); iniciarOrbita();} },400));
      } else {
        timers.push(setTimeout(()=>{ if(!vivo)return;
          map.flyTo({center:[lng,lat],zoom:alvoZoom,pitch:alvoPitch,bearing:alvoBear,duration:6000,curve:1.45,essential:true});
        },500));
        timers.push(setTimeout(()=>{ if(vivo) iniciarOrbita(); },6900));
      }
    };
    map.on('load',aoPronto);
    timers.push(setTimeout(aoPronto,300)); // fallback caso 'load' demore pelos tiles
    map.on('error',()=>{});
    return true;
  },
  estacao(e){ estAtual=e; aplicarMood(e); },
  parar(){
    vivo=false;
    if(orbita){cancelAnimationFrame(orbita);orbita=null;}
    timers.forEach(t=>clearTimeout(t)); timers=[];
    removerMonumento();
    if(map){try{map.remove();}catch(e){} map=null;}
    const el=document.getElementById('modal-mini'); if(el)el.style.background='';
  }
};
})();
