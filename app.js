"use strict";
async function startConsole(){
const {groups,activeGroup,groupURL,warning}=await window.CCG_GROUPS.init();
const $=id=>document.getElementById(id);
window.CCG_WEATHER?.initAlerts();
const mk=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
$("group").replaceChildren(mk("option","","Selecciona un grup"));$("group").firstChild.value="";$("group").disabled=false;
if(warning){$("groups-warning").textContent=warning;$("groups-warning").hidden=false;}
for(const group of groups){const option=mk("option","",group.name);option.value=group.id;$("group").append(option);}
$("group").value=activeGroup?.id??"";
$("group").addEventListener("change",()=>{const target=groupURL($("group").value,location.href);if(target)location.assign(target);});
if(activeGroup){
$("group-welcome").hidden=true;
$("route-controls").hidden=false;
$("main-content").hidden=false;
$("route-summary").hidden=false;
const bundledRoutes=activeGroup.routes;
const {parseSchedule,mergeSchedule,metadata,fetchSchedule}=window.CCG_SHEET;
let routes=mergeSchedule(bundledRoutes,bundledRoutes);
const sheetCacheKey=activeGroup.cacheKey;
let cachedSchedule=null;
try{cachedSchedule=localStorage.getItem(sheetCacheKey);if(cachedSchedule)routes=mergeSchedule(parseSchedule(cachedSchedule),bundledRoutes);}catch{}
const fmt=new Intl.NumberFormat("ca-ES",{maximumFractionDigits:1});
const formatDate=d=>new Intl.DateTimeFormat("ca-ES",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(d+"T12:00:00Z"));
const shortDate=d=>d.slice(8,10)+"/"+d.slice(5,7);
const routeById=id=>routes.find(r=>r.id===id);
const monthName=m=>new Intl.DateTimeFormat("ca-ES",{month:"long",timeZone:"UTC"}).format(new Date(m+"-01T12:00:00Z"));
const capitalize=s=>s.charAt(0).toUpperCase()+s.slice(1);
document.title="Recorreguts "+activeGroup.name+" 2027 · Club Ciclista Gràcia";
$("page-title").textContent="Recorreguts · "+activeGroup.name;
$("footer").textContent="Club Ciclista Gràcia · "+activeGroup.name+" · Temporada 2027";
const months=()=>[...new Set(routes.map(r=>r.date.slice(0,7)))].sort();
const {madridDate,selectRoutes}=window.CCG_FILTER;
let currentMonth="next",today=madridDate();
const first=selectRoutes(routes,currentMonth,today)[0];
let shown=new Set(first?[first.id]:[]),focused=first?.id??null;
const map=L.map("map",{scrollWheelZoom:false,preferCanvas:true,zoomControl:false}).setView([41.50,2.05],9);
L.control.zoom({zoomInTitle:"Amplia el mapa",zoomOutTitle:"Redueix el mapa"}).addTo(map);
const base=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',className:"osm-base"});
let loaded=0; base.on("tileload",()=>{loaded++;$("tiles-notice").hidden=true;});
base.on("tileerror",()=>{if(!loaded)$("tiles-notice").hidden=false;});
base.addTo(map);
const directions=window.CCG_DIRECTION?.attach(map,L,$("show-direction"));
const routeLayers=new Map(),routeMarks=new Map();
const trackCache=new Map(),trackQueue=[];
let activeLoads=0;
function trackState(r){
  if(r.gpxError)return "invalid";
  if(!r.gpx)return "pending";
  return trackCache.get(r.gpx)?.state||"unloaded";
}
function trackLabel(r){
  return ({invalid:"Nom GPX no vàlid",pending:"GPX pendent",loading:"Carregant GPX…",error:"GPX no disponible"})[trackState(r)]||"";
}
function installCachedTracks(){
  for(const r of routes){
    const entry=trackCache.get(r.gpx);
    if(entry?.state==="ready"){r.segments=entry.data.segments;r.profile=entry.data.profile;}
  }
}
function pumpTrackQueue(){
  while(activeLoads<4&&trackQueue.length){
    const file=trackQueue.shift();activeLoads++;
    window.CCG_GPX.fetchTrack(file).then(data=>{
      trackCache.set(file,{state:"ready",data});
      installCachedTracks();rebuildLayers();render([...shown].some(id=>routeById(id)?.gpx===file));
    }).catch(err=>{
      console.warn("GPX:",file,err);
      trackCache.set(file,{state:"error",at:Date.now()});render(false);
    }).finally(()=>{activeLoads--;pumpTrackQueue();});
  }
}
function loadSelectedTracks(){
  for(const id of shown){
    const r=routeById(id);if(!r?.gpx||r.gpxError)continue;
    const entry=trackCache.get(r.gpx);
    if(entry&&!(entry.state==="error"&&Date.now()-entry.at>60000))continue;
    trackCache.set(r.gpx,{state:"loading"});trackQueue.push(r.gpx);
  }
  pumpTrackQueue();
}

function rebuildLayers(){
  routeLayers.forEach((line,id)=>{map.removeLayer(line);map.removeLayer(routeMarks.get(id));});
  routeLayers.clear();routeMarks.clear();
  routes.forEach(r=>{
  if(!r.segments.length)return;
  const line=L.polyline(r.segments,{color:r.color,weight:4.5,opacity:.93,lineCap:"round",lineJoin:"round"});
  const popup=mk("div"); popup.append(mk("strong","",r.name),mk("div","",shortDate(r.date)+" · "+fmt.format(r.distance)+" km"));
  const btn=mk("button","secondary","Veure aquesta ruta");btn.type="button";btn.addEventListener("click",()=>selectOnly(r.id));popup.append(btn);
  line.bindPopup(popup);line.on("click",()=>{focused=r.id;syncMap(false);drawList();drawDetails();});
  routeLayers.set(r.id,line);
  const marker=L.circleMarker(r.segments[0][0],{radius:6,color:"#fff",weight:2,fillColor:r.color,fillOpacity:1});
  marker.bindTooltip(mk("span","","Inici: "+r.name));
  routeMarks.set(r.id,marker);
  });
}
rebuildLayers();
const available=()=>selectRoutes(routes,currentMonth,today);
function fitMap(){
  const bounds=L.latLngBounds([]);
  (shown.size?[...shown]:available().map(r=>r.id)).forEach(id=>{const layer=routeLayers.get(id);if(layer)bounds.extend(layer.getBounds());});
  if(bounds.isValid())map.fitBounds(bounds,{padding:[22,22],maxZoom:15,animate:false});
  else if(shown.size)map.setView([41.50,2.05],9,{animate:false});
}
function syncMap(fit){
  routeLayers.forEach((line,id)=>{
    const show=shown.has(id);
    if(show&&!map.hasLayer(line)){line.addTo(map);routeMarks.get(id).addTo(map);}
    if(!show&&map.hasLayer(line)){map.removeLayer(line);map.removeLayer(routeMarks.get(id));}
    if(show)line.setStyle({weight:id===focused?5:3.5,opacity:id===focused?.96:.7});
  });
  if(focused&&shown.has(focused)&&routeLayers.has(focused))routeLayers.get(focused).bringToFront();
  const mapped=[...shown].filter(id=>routeLayers.has(id)).length;
  const pending=shown.size-mapped;
  const single=shown.size===1?routeById([...shown][0]):null;
  const singleLabel=single&&pending?trackLabel(single):"";
  const loading=[...shown].filter(id=>trackState(routeById(id))==="loading").length;
  $("map-caption").textContent=shown.size===0?"Cap recorregut visible":single?single.name+(singleLabel?" · "+singleLabel:""):mapped+" recorreguts visibles"+(loading?" · "+loading+" carregant":"")+(pending-loading?" · "+(pending-loading)+" sense traçat":"");
  $("fit").disabled=shown.size?mapped===0:!available().some(r=>routeLayers.has(r.id));
  $("gpx-notice").hidden=!(single&&pending);
  if(single&&pending)$("gpx-notice").textContent=singleLabel||"Traçat GPX pendent d'incorporar";
  if(fit)fitMap();
  directions?.setRoutes(routes.filter(r=>shown.has(r.id)),focused);
}
function selectOnly(id){shown=new Set([id]);focused=id;map.closePopup();render(true);}
function toggle(id,checked){
  if(checked){shown.add(id);focused=id;}else{shown.delete(id);if(focused===id)focused=shown.size===1?[...shown][0]:null;}
  render(true);
}
function drawList(){
  const list=$("route-list"); const scrollTop=list.scrollTop; list.replaceChildren();
  const filtered=available();
  $("route-count").textContent=filtered.length;
  $("route-count-label").textContent=filtered.length===1?"sortida programada":"sortides programades";
  if(!filtered.length)list.append(mk("p","no-routes","No hi ha cap propera sortida programada. Consulta la resta de la temporada."));
  filtered.forEach(r=>{
    const row=mk("div","route"+(focused===r.id&&shown.has(r.id)?" active":""));row.style.setProperty("--route-color",r.color);
    const cb=mk("input");cb.type="checkbox";cb.checked=shown.has(r.id);cb.setAttribute("aria-label","Mostra "+r.name);cb.addEventListener("change",()=>toggle(r.id,cb.checked));
    const b=mk("button");b.type="button";b.setAttribute("aria-pressed",String(shown.size===1&&shown.has(r.id)));b.addEventListener("click",()=>selectOnly(r.id));
    const date=mk("div","route-date");date.append(mk("span","dot"),document.createTextNode(shortDate(r.date)+" · "+r.departure));
    b.append(date,mk("div","route-title",r.name),mk("div","route-meta",fmt.format(r.distance)+" km · "+fmt.format(r.elevation)+" m+"));
    const status=trackLabel(r);if(status)b.append(mk("div","route-pending",status));
    row.append(cb,b);list.append(row);
  });
  list.scrollTop=scrollTop;
  const missing=filtered.filter(r=>["pending","invalid","error"].includes(trackState(r))).length;
  $("selection-status").textContent=shown.size+" de "+filtered.length+" sortides seleccionades"+(missing?" · "+missing+(missing===1?" GPX pendent":" GPX pendents"):"");
  $("all").disabled=currentMonth==="next"?routes.length===0:filtered.every(r=>shown.has(r.id));$("none").disabled=shown.size===0;
}
function metric(label,value,unit,note){
  const item=mk("div","metric");const strong=mk("strong","",value);if(unit)strong.append(document.createTextNode(" "),mk("small","",unit));item.append(mk("span","",label),strong);if(note)item.append(mk("p","metric-note",note));return item;
}
function link(text,href,kind,download){
  const a=mk("a","btn"+(kind?" outline":""),text);a.href=href;
  if(download)a.download=download;else{a.target="_blank";a.rel="noopener noreferrer";}
  return a;
}
function drawDetails(){
  const detail=$("details");detail.replaceChildren();
  const r=focused&&shown.has(focused)?routeById(focused):shown.size===1?routeById([...shown][0]):null;
  window.CCG_WEATHER?.setAlertContext(r);
  if(!r){
    if(currentMonth==="next"&&!available().length){
      detail.append(mk("h2","detail-title","Cap propera sortida"),mk("p","empty","Selecciona un mes o tota la temporada per consultar les sortides anteriors."));
      return;
    }
    detail.append(mk("h2","detail-title",shown.size?"Recorreguts seleccionats":"Tria un recorregut"));
    detail.append(mk("p","empty",shown.size?"Clica una de les sortides per veure'n la fitxa completa.":"Selecciona una sortida al llistat per consultar el mapa, l'itinerari i el GPX."));
    if(shown.size){const ul=mk("ul","overview-list");[...shown].sort().forEach(id=>{const x=routeById(id);const li=mk("li");const b=mk("button");b.type="button";b.append(mk("strong","",shortDate(x.date)+" · "+x.name),mk("span","",fmt.format(x.distance)+" km"+(trackLabel(x)?" · "+trackLabel(x):"")));b.onclick=()=>selectOnly(id);li.append(b);ul.append(li)});detail.append(ul);}
    return;
  }
  const header=mk("div","details-top");const name=mk("div");name.append(mk("p","date-label","Dissabte "+formatDate(r.date)),mk("h2","detail-title",r.name));
  const actions=mk("div","actions");if(trackState(r)==="ready")actions.append(link("Descarrega GPX","gpx/"+encodeURIComponent(r.gpx),false,r.gpx));const trackLink=r.trackInfo?.provisional&&r.trackInfo.url;const routeLink=trackLink||r.url;if(routeLink)actions.append(link(trackLink&&trackLink!==r.url?"Ride with GPS (GPX de prova)":"Ride with GPS",routeLink,true));
  header.append(name,actions);detail.append(header);
  const grid=mk("div","metric-grid");grid.append(metric("Distància",fmt.format(r.distance),"km"),metric("Desnivell positiu",fmt.format(r.elevation),"m"),metric("Velocitat mitjana aproximada",Number.isFinite(r.speed)?fmt.format(r.speed):"—",Number.isFinite(r.speed)?"km/h":""),metric("Hora de sortida del grup",r.departure,"h","(Jardinets de Gràcia)"),metric("Sortida del sol",r.sunrise||"—",r.sunrise?"h":""),metric("Hora aproximada d’arribada",r.arrival,"h","(inclou la parada de 40 min per esmorzar)"));detail.append(grid);
  if(window.CCG_WEATHER){const weather=window.CCG_WEATHER.weatherPanel(r);detail.append(weather);weather.refreshWeather();}
  if(r.trackInfo?.provisional)detail.append(mk("p","pending-note","Traçat GPX de prova ("+fmt.format(r.trackInfo.distance)+" km). La fitxa mostra les dades de la programació del club."+(r.url&&r.url!==r.trackInfo.url?" L'enllaç Ride with GPS correspon al GPX de prova.":"")));
  const status=trackState(r);
  if(status==="pending")detail.append(mk("p","pending-note","El traçat i l'arxiu GPX d'aquesta sortida encara estan pendents d'incorporar."));
  if(status==="invalid")detail.append(mk("p","pending-note","El nom del fitxer GPX al full de programació no és vàlid."));
  if(status==="error")detail.append(mk("p","pending-note","No s'ha pogut carregar el fitxer GPX. Comproveu el nom i que estigui publicat."));
  if(status==="loading")detail.append(mk("p","empty","Carregant el traçat GPX…"));
  detail.append(mk("h3","section-title","Itinerari"));
  const iti=mk("div","itinerary");
  [["Anada",r.outbound,""],["Tornada",r.return," return"]].forEach(([name,desc,cls])=>{
    const leg=mk("div","leg"+cls);leg.append(mk("h3","",name),mk("p",desc?"":"missing",desc||"Informació pendent d'incorporar."));iti.append(leg);
  });
  detail.append(iti);
  if(r.profile.length>1){
    const wrapper=mk("div","profile-wrap");const ph=mk("div","profile-header");ph.append(mk("h3","","Perfil d'altimetria"),mk("span","","Dades del GPX"));wrapper.append(ph);
    const c=mk("canvas");c.id="profile";c.setAttribute("role","img");c.setAttribute("aria-label","Perfil d'altitud: entre "+Math.round(Math.min(...r.profile.map(p=>p[1])))+" i "+Math.round(Math.max(...r.profile.map(p=>p[1])))+" metres");wrapper.append(c,mk("p","profile-note","Perfil orientatiu a partir dels punts GPS. Les dades de distància i desnivell de la fitxa són les de la programació del club."));detail.append(wrapper);
    requestAnimationFrame(()=>drawProfile(c,r));
  }
}
function drawProfile(c,r){
  if(!c||!c.isConnected)return;const w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;
  const dpi=window.devicePixelRatio||1;c.width=w*dpi;c.height=h*dpi;const ctx=c.getContext("2d");ctx.scale(dpi,dpi);
  const p=r.profile;const maxDist=p[p.length-1][0];const minY=Math.floor(Math.min(...p.map(v=>v[1]))/100)*100;const maxY=Math.max(minY+100,Math.ceil(Math.max(...p.map(v=>v[1]))/100)*100);
  const L=40,R=w-10,T=10,B=h-25;const x=v=>L+(R-L)*v/maxDist,y=v=>B-(B-T)*(v-minY)/(maxY-minY);
  ctx.font="11px system-ui";ctx.fillStyle="#607387";ctx.strokeStyle="#dce5ed";ctx.lineWidth=1;
  for(let i=0;i<4;i++){const alt=minY+(maxY-minY)*i/3,yy=y(alt);ctx.beginPath();ctx.moveTo(L,yy);ctx.lineTo(R,yy);ctx.stroke();ctx.textAlign="right";ctx.fillText(Math.round(alt)+" m",L-5,yy+4);}
  ctx.beginPath();ctx.moveTo(x(p[0][0]),B);p.forEach(v=>ctx.lineTo(x(v[0]),y(v[1])));ctx.lineTo(x(maxDist),B);ctx.closePath();ctx.fillStyle=r.color+"25";ctx.fill();
  ctx.beginPath();p.forEach((v,i)=>i?ctx.lineTo(x(v[0]),y(v[1])):ctx.moveTo(x(v[0]),y(v[1])));ctx.strokeStyle=r.color;ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle="#607387";for(let i=0;i<=4;i++){ctx.textAlign=i===0?"left":i===4?"right":"center";ctx.fillText(Math.round(maxDist*i/4)+" km",x(maxDist*i/4),h-5);}
}
function render(fit){loadSelectedTracks();drawList();syncMap(fit);drawDetails();}
function rebuildMonths(){
$("month").replaceChildren();
const nextOption=mk("option","","Propera sortida");nextOption.value="next";$("month").append(nextOption);
const allOption=mk("option","","Tota la temporada");allOption.value="all";$("month").append(allOption);
months().forEach(m=>{const o=mk("option","",capitalize(monthName(m)));o.value=m;$("month").append(o);});
$("month").value=currentMonth;
}
rebuildMonths();
function changeMode(mode){
  today=madridDate();
  if(currentMonth!==mode)$("route-list").scrollTop=0;
  currentMonth=mode;
  $("month").value=mode;
  shown=new Set(available().map(r=>r.id));
  focused=shown.size===1?[...shown][0]:null;
  map.closePopup();
  render(true);
}
$("month").addEventListener("change",()=>changeMode($("month").value));
$("all").onclick=()=>changeMode(currentMonth==="next"?"all":currentMonth);
function refreshDate(){
  const newDay=madridDate();
  if(newDay!==today){
    today=newDay;
    if(currentMonth==="next")changeMode("next");
  }
}
setInterval(refreshDate,60000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshDate();});
$("none").onclick=()=>{shown.clear();focused=null;render(false);};
$("fit").onclick=fitMap;
window.addEventListener("resize",()=>{map.invalidateSize();const c=$("profile");const r=focused&&shown.has(focused)?routeById(focused):shown.size===1?routeById([...shown][0]):null;if(c&&r)drawProfile(c,r);});
render(true);

// Refresh on opening, every minute while visible, and when returning to the tab.
let syncInFlight=false,lastSyncStarted=0;
function applySchedule(schedule){
  const next=mergeSchedule(schedule,bundledRoutes);
  if(JSON.stringify(metadata(next))===JSON.stringify(metadata(routes)))return;
  const prevFirst=available()[0]?.id,previousShown=shown.size;
  routes=next;installCachedTracks();
  if(!["next","all",...months()].includes(currentMonth))currentMonth="next";
  const candidates=available();const ids=new Set(candidates.map(r=>r.id));
  shown=new Set([...shown].filter(id=>ids.has(id)));
  if(currentMonth==="next"&&(previousShown||!prevFirst)&&prevFirst!==candidates[0]?.id){shown=new Set(candidates.map(r=>r.id));}
  if(!focused||!shown.has(focused))focused=shown.size===1?[...shown][0]:null;
  rebuildMonths();map.closePopup();rebuildLayers();render(prevFirst!==candidates[0]?.id||previousShown!==shown.size);
}
function cacheSchedule(schedule){
  const quote=s=>'"'+String(s??'').replace(/"/g,'""')+'"';
  const columns=["id","date","name","distance","elevation","speed","departure","arrival","outbound","return","url","sunrise","gpxFile"];
  const csv=[[...window.CCG_SHEET.HEADERS,window.CCG_SHEET.SUNRISE_HEADER,window.CCG_SHEET.GPX_HEADER].map(quote).join(','),...schedule.map(r=>columns.map(k=>quote(r[k])).join(','))].join('\n');
  try{localStorage.setItem(sheetCacheKey,csv);}catch{}
}
async function refreshSheet(){
  if(syncInFlight)return;syncInFlight=true;lastSyncStarted=Date.now();
  try{
    const schedule=await fetchSchedule(activeGroup.csvUrl);applySchedule(schedule);cacheSchedule(schedule);loadSelectedTracks();
    $("sheet-status").textContent="";$("sheet-status").dataset.state="synced";$("sheet-status").hidden=true;
  }catch(err){
    console.warn("Google Sheets: no s'ha pogut sincronitzar",err);
    $("sheet-status").textContent="No s'han pogut actualitzar les dades. Es mostren les últimes dades disponibles.";$("sheet-status").dataset.state="offline";$("sheet-status").hidden=false;
  }finally{syncInFlight=false;}
}
refreshSheet();
setInterval(()=>{if(!document.hidden)refreshSheet();},60000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&Date.now()-lastSyncStarted>15000)refreshSheet();});
}
}
startConsole().catch(err=>{
  console.error(err);
  const el=document.getElementById("groups-warning");
  el.textContent="No s’ha pogut iniciar la consola. Torneu a carregar la pàgina.";el.hidden=false;
});
