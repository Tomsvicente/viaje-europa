// Mapa con calles de cada ciudad. Mosaicos de OpenFreeMap (datos de OpenStreetMap), dibujados con MapLibre.
// Lo que se mira o se descarga queda en la caché 'mapa-calles' y se ve sin conexión.
const Calles=(()=>{
const CACHE='mapa-calles',TPL='viaje-mosaicos',META='https://tiles.openfreemap.org/planet';
let tpl=null;
async function template(){
  if(tpl)return tpl;
  tpl=(async()=>{
    try{const j=await (await fetch(META)).json();localStorage.setItem(TPL,j.tiles[0]);return j.tiles[0]}
    catch(e){tpl=null;const t=localStorage.getItem(TPL);if(t)return t;throw e}
  })();
  return tpl;
}
const key=(z,x,y)=>new URL(`mosaico/${z}/${x}/${y}`,location.href).href;
async function tile(z,x,y,signal){
  const c=await caches.open(CACHE),k=key(z,x,y),hit=await c.match(k);
  if(hit)return{data:await hit.arrayBuffer(),bytes:0};
  const t=await template(),r=await fetch(t.replace('{z}',z).replace('{x}',x).replace('{y}',y),{signal});
  if(!r.ok&&r.status!==404)throw new Error('mosaico '+r.status);
  const data=r.ok?await r.arrayBuffer():new ArrayBuffer(0),bytes=+r.headers.get('content-length')||data.byteLength;
  c.put(k,new Response(data.slice(0))).catch(()=>{});
  return{data,bytes};
}
const tx=(lon,z)=>Math.floor((lon+180)/360*2**z);
const ty=(lat,z)=>{const r=lat*Math.PI/180;return Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*2**z)};
function tilesFor(center,points){
  const s=new Set(),box=(lon,lat,km)=>{const a=km/111.3,b=a/Math.cos(lat*Math.PI/180);
    for(let z=0;z<=14;z++)for(let x=tx(lon-b,z);x<=tx(lon+b,z);x++)for(let y=ty(lat+a,z);y<=ty(lat-a,z);y++)s.add(z+'/'+x+'/'+y)};
  box(center[0],center[1],2.2);points.forEach(p=>box(p[0],p[1],.9));
  return[...s];
}
async function missing(list){const c=await caches.open(CACHE),h=await Promise.all(list.map(t=>c.match(key(...t.split('/')))));return list.filter((t,i)=>!h[i])}
// Límite de OpenFreeMap por descarga: 50 MB y 4 pedidos a la vez.
async function download(list,step){
  const q=[...list];let done=0,bytes=0,err=null;
  await Promise.all([0,1,2,3].map(async()=>{while(q.length&&!err){const t=q.shift();try{bytes+=(await tile(...t.split('/'))).bytes;if(bytes>48e6)throw new Error('limite')}catch(e){err=e}step(++done,list.length,bytes)}}));
  if(err)throw err;return bytes;
}
const F=['Gabarito'],line=(id,cls,w,color,min=0)=>({id,type:'line',source:'m','source-layer':'transportation',minzoom:min,filter:['in',['get','class'],['literal',cls]],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':color,'line-width':['interpolate',['exponential',1.5],['zoom'],11,w/6,14,w/1.8,18,w*5]}});
const fill=(id,layer,color,filter,min=0)=>({id,type:'fill',source:'m','source-layer':layer,minzoom:min,...(filter?{filter}:{}),paint:{'fill-color':color}});
const cls=(...c)=>['in',['get','class'],['literal',c]];
const halo={'text-color':'#2c3b39','text-halo-color':'#e6e4e5','text-halo-width':1.6};
const STYLE={version:8,sources:{
  m:{type:'vector',tiles:['viaje://{z}/{x}/{y}'],maxzoom:14,attribution:'<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>'},
  p:{type:'geojson',data:{type:'FeatureCollection',features:[]}}},
layers:[{id:'bg',type:'background',paint:{'background-color':'#dbd9da'}},
  fill('verde','landcover','#cdd2ba',cls('grass','wood','farmland')),fill('parque','park','#c8cfb0'),fill('uso','landuse','#cdd2ba',cls('cemetery','pitch','stadium')),
  fill('agua','water','#a9c9c4'),{id:'rio',type:'line',source:'m','source-layer':'waterway',paint:{'line-color':'#a9c9c4','line-width':['interpolate',['linear'],['zoom'],11,1,17,5]}},
  fill('peatonal','transportation','#e6e0e1',['==',['geometry-type'],'Polygon']),
  fill('casas','building','#cbc7c9',null,14),
  line('b3',['minor','service','track'],4.6,'#c3bfc1',13),line('b2',['primary','secondary','tertiary','trunk','motorway'],7,'#bcb6b8'),
  line('senda',['path','pedestrian'],1.6,'#efe6e8',14),line('c3',['minor','service','track'],3.6,'#e9e6e7',13),line('c2',['secondary','tertiary'],5.4,'#f0e2e4'),line('c1',['primary','trunk','motorway'],5.8,'#efd1d4'),
  {...line('tren',['rail','transit'],1.6,'#8fa19e',12),filter:['all',cls('rail','transit'),['!=',['get','brunnel'],'tunnel']]},
  {id:'n-calle',type:'symbol',source:'m','source-layer':'transportation_name',minzoom:14,layout:{'symbol-placement':'line','text-field':['get','name'],'text-font':F,'text-size':['interpolate',['linear'],['zoom'],14,11.5,18,15]},paint:{...halo,'text-color':'#51605d'}},
  {id:'n-agua',type:'symbol',source:'m','source-layer':'water_name',layout:{'text-field':['get','name'],'text-font':F,'text-size':13},paint:{'text-color':'#3f6761','text-halo-color':'#c3dcd8','text-halo-width':1.2}},
  {id:'n-barrio',type:'symbol',source:'m','source-layer':'place',filter:cls('suburb','quarter','neighbourhood','village','town','city','island'),layout:{'text-field':['coalesce',['get','name:es'],['get','name']],'text-font':F,'text-size':['match',['get','class'],'city',18,'town',16,14],'text-max-width':8},paint:{...halo,'text-color':'#4a5a57'}},
  {id:'pts',type:'circle',source:'p',paint:{'circle-radius':['case',['get','sel'],18,14],'circle-color':['case',['get','sel'],'#4b6864','#efd1d4'],'circle-stroke-color':['case',['get','sel'],'#fbe8ed','#4b6864'],'circle-stroke-width':2.5}},
  {id:'pts-num',type:'symbol',source:'p',layout:{'text-field':['get','num'],'text-font':F,'text-size':15,'text-allow-overlap':true,'text-ignore-placement':true},paint:{'text-color':['case',['get','sel'],'#fbe8ed','#2c3b39']}},
  {id:'pts-n',type:'symbol',source:'p',layout:{'text-field':['get','name'],'text-font':F,'text-size':14.5,'text-max-width':8,'text-variable-anchor':['left','right','top','bottom'],'text-radial-offset':1.35,'text-justify':'auto','symbol-sort-key':['case',['get','sel'],0,1]},paint:{...halo,'text-halo-width':2.2}}]};
let ready=false;
function create(el,{pick,fail}){
  if(!ready){maplibregl.addProtocol('viaje',async(p,a)=>({data:(await tile(...p.url.slice(8).split('/'),a.signal)).data}));ready=true}
  const map=new maplibregl.Map({container:el,style:STYLE,center:[5,45],zoom:4,maxZoom:18.5,dragRotate:false,pitchWithRotate:false,touchPitch:false,attributionControl:{compact:true},
    locale:{'NavigationControl.ZoomIn':'Acercar','NavigationControl.ZoomOut':'Alejar','GeolocateControl.FindMyLocation':'Mostrar dónde estoy','GeolocateControl.LocationNotAvailable':'Ubicación no disponible','AttributionControl.ToggleAttribution':'Ver créditos','Map.Title':'Mapa de la ciudad'}});
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
  map.addControl(new maplibregl.GeolocateControl({positionOptions:{enableHighAccuracy:true},trackUserLocation:true}),'top-right');
  map.on('error',e=>fail(e));
  map.on('click',e=>{const b=[[e.point.x-14,e.point.y-14],[e.point.x+14,e.point.y+14]],f=map.queryRenderedFeatures(b,{layers:['pts','pts-n']});if(f.length)pick(f[0].properties.id)});
  let pts=null;const flush=()=>{if(pts&&map.getSource('p'))map.getSource('p').setData(pts)};
  map.on('load',flush);
  return{map,points(l){pts={type:'FeatureCollection',features:l.map(p=>({type:'Feature',geometry:{type:'Point',coordinates:[p.lon,p.lat]},properties:{id:p.id,num:p.num,name:p.name,sel:!!p.sel}}))};flush()},
    fit(c,l){if(!l.length)return map.jumpTo({center:c,zoom:13});const b=new maplibregl.LngLatBounds();l.forEach(p=>b.extend([p.lon,p.lat]));map.fitBounds(b,{padding:{top:44,bottom:50,left:44,right:84},maxZoom:15.5,animate:false})},
    fly(p){map.easeTo({center:[p.lon,p.lat],zoom:Math.max(map.getZoom(),16),duration:matchMedia('(prefers-reduced-motion:reduce)').matches?0:600})}};
}
return{create,tilesFor,missing,download};
})();
