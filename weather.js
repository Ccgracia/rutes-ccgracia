/* CCG: route-day forecast and the official Meteocat alert widget. No credentials. */
(function(root,factory){
  const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CCG_WEATHER=api;
})(typeof window==='undefined'?globalThis:window,function(){
  'use strict';
  const FORECAST_TTL=15*60*1000, ALERT_TTL=10*60*1000;
  const ALERT_URL='https://static-m.meteo.cat/ginys/mapaAvisos?language=ca&color=2c3e50&target=_blank';
  const FORECAST_URL='https://api.open-meteo.com/v1/forecast';
  const VARIABLES=['temperature_2m','apparent_temperature','precipitation_probability','weather_code','wind_speed_10m','wind_gusts_10m','wind_direction_10m'];
  const BASE=[41.39755,2.15855]; // Jardinets de Gràcia, approximate point
  const dateFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'});
  function madridDate(now=new Date()){
    const p=Object.fromEntries(dateFormatter.formatToParts(now).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`;
  }
  function daysUntil(date,now=new Date()){
    const a=Date.parse(date+'T00:00:00Z'),b=Date.parse(madridDate(now)+'T00:00:00Z');return (a-b)/86400000;
  }
  function mins(time){if(!/^\d{1,2}:\d{2}$/.test(time||''))return null;const [h,m]=time.split(':').map(Number);return h<24&&m<60?h*60+m:null;}
  const hourLabel=m=>`${String(Math.min(23,Math.round(m/60))).padStart(2,'0')}:00`;
  const validPoint=p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180;
  function distance(a,b){const k=Math.PI/180,d=(b[0]-a[0])*k,e=(b[1]-a[1])*k;return 12742*Math.asin(Math.sqrt(Math.min(1,Math.sin(d/2)**2+Math.cos(a[0]*k)*Math.cos(b[0]*k)*Math.sin(e/2)**2)));}
  function routePoints(route){
    const dep=mins(route.departure),arr=mins(route.arrival);if(dep===null)return [];
    const segments=(route.segments||[]).filter(s=>Array.isArray(s)&&s.length>1&&s.every(validPoint));
    if(!segments.length)return [{label:'Sortida · Jardinets de Gràcia',coord:BASE,minute:dep}];
    const start=segments[0][0],end=segments.at(-1).at(-1);
    if(arr===null||arr<=dep)return [{label:'Sortida · inici del GPX',coord:start,minute:dep}];
    const legs=[];let total=0;
    for(const s of segments)for(let i=1;i<s.length;i++){const len=distance(s[i-1],s[i]);if(len>0){legs.push({a:s[i-1],b:s[i],len,offset:total});total+=len;}}
    const halfway=legs.find(l=>l.offset+l.len>=total/2);let mid=start;
    if(halfway){const f=(total/2-halfway.offset)/halfway.len;mid=[halfway.a[0]+f*(halfway.b[0]-halfway.a[0]),halfway.a[1]+f*(halfway.b[1]-halfway.a[1])];}
    return [{label:'Sortida · inici del GPX',coord:start,minute:dep},{label:'Mig recorregut (aprox.)',coord:mid,minute:Math.round((dep+arr)/2)},{label:'Arribada · final del GPX',coord:end,minute:arr}];
  }
  function buildRequest(date,points){
    const q=new URLSearchParams({latitude:points.map(p=>p.coord[0].toFixed(4)).join(','),longitude:points.map(p=>p.coord[1].toFixed(4)).join(','),hourly:VARIABLES.join(','),timezone:'Europe/Madrid',start_date:date,end_date:date,temperature_unit:'celsius',wind_speed_unit:'kmh'});
    return FORECAST_URL+'?'+q;
  }
  function weatherText(code){
    if(code===0)return ['☀️','Cel serè'];if(code===1||code===2)return ['🌤️','Intervals de núvols'];if(code===3)return ['☁️','Ennuvolat'];
    if([45,48].includes(code))return ['🌫️','Boira'];if([51,53,55,56,57].includes(code))return ['🌦️','Plugim'];
    if([61,63,65,66,67,80,81,82].includes(code))return ['🌧️','Pluja o ruixats'];if([71,73,75,77,85,86].includes(code))return ['🌨️','Neu'];
    if([95,96,99].includes(code))return ['⛈️','Tempesta'];return ['','Estat del cel no disponible'];
  }
  function parseForecast(data,date,points){
    const rows=Array.isArray(data)?data:[data];if(rows.length!==points.length)throw Error('Nombre de punts inesperat');
    return points.map((p,i)=>{const h=rows[i]?.hourly,time=hourLabel(p.minute),k=h?.time?.indexOf(date+'T'+time);if(k==null||k<0)throw Error('Hora no disponible');
      const val=key=>Number.isFinite(h[key]?.[k])?h[key][k]:null;
      const temp=val('temperature_2m');if(temp===null)throw Error('Previsió incompleta');
      return {label:p.label,time,minute:p.minute,temp,feels:val('apparent_temperature'),rain:val('precipitation_probability'),code:val('weather_code'),wind:val('wind_speed_10m'),gust:val('wind_gusts_10m'),dir:val('wind_direction_10m')};
    });
  }
  const cache=new Map();
  async function getForecast(date,points){
    const url=buildRequest(date,points),old=cache.get(url);if(old&&Date.now()-old.at<FORECAST_TTL){const result=await old.promise;return {rows:parseForecast(result.data,date,points),at:result.at};}
    const item={at:Date.now(),promise:null};item.promise=(async()=>{
      const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),12000);
      try{const response=await fetch(url,{signal:ctrl.signal,credentials:'omit',cache:'no-cache'});if(!response.ok)throw Error('HTTP '+response.status);return {data:await response.json(),at:Date.now()};}finally{clearTimeout(timeout);}
    })();cache.set(url,item);if(cache.size>40)cache.delete(cache.keys().next().value);
    try{const result=await item.promise;return {rows:parseForecast(result.data,date,points),at:result.at};}catch(e){if(cache.get(url)===item)cache.delete(url);throw e;}
  }
  const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
  const fmt=(n,unit)=>Number.isFinite(n)?Math.round(n)+' '+unit:'—';
  function extLink(text,url){const a=el('a','',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
  function weatherPanel(route){
    const sec=el('section','weather-panel');sec.setAttribute('aria-label','Previsió meteorològica');
    const title=el('h3','section-title','Previsió meteorològica de la sortida'),status=el('p','weather-status');status.setAttribute('aria-live','polite');
    const body=el('div','weather-grid'),note=el('p','weather-note');const source=el('p','weather-source');source.append('Font: ',extLink('Open-Meteo','https://open-meteo.com/'),' · ',extLink('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/'),' · ');const anchor=el('a','','Avisos oficials de Meteocat ↓');anchor.href='#avisos-oficials';source.append(anchor);
    sec.append(title,status,body,note,source);
    function clear(message){body.replaceChildren();note.textContent='';status.textContent=message;}
    let runId=0;
    async function refresh(){
      const run=++runId,d=daysUntil(route.date),points=routePoints(route);
      if(!Number.isFinite(d)){clear('Data de sortida no disponible.');return;}
      if(d<0){clear('Sortida finalitzada. No es mostra una previsió meteorològica passada.');return;}
      if(d>7){clear('La previsió estarà disponible automàticament quan faltin 7 dies o menys per a la sortida.');return;}
      if(!points.length){clear('Cal indicar l’hora de sortida per consultar la previsió.');return;}
      status.textContent='Consultant la previsió…';
      try{
        const result=await getForecast(route.date,points);if(run!==runId||!sec.isConnected)return;
        body.replaceChildren();
        for(const row of result.rows){
          const card=el('article','weather-card');const [emoji,description]=weatherText(row.code);card.append(el('div','weather-location',row.label),el('div','weather-hour',row.time+' h · previsió horària'));const t=el('div','weather-main');t.append(el('span','weather-symbol',emoji),el('strong','weather-temp',fmt(row.temp,'°C')));card.append(t,el('div','weather-sky',description));
          const values=el('dl','weather-values');
          const direction=Number.isFinite(row.dir)?' '+['N','NE','E','SE','S','SO','O','NO'][Math.round(row.dir/45)%8]:'';
          for(const [label,value] of [['Sensació',fmt(row.feels,'°C')],['Prob. de pluja',fmt(row.rain,'%')],['Vent',fmt(row.wind,'km/h')+(row.wind!==null?direction:'')],['Ratxes',fmt(row.gust,'km/h')]]){values.append(el('dt','',label),el('dd','',value));}
          card.append(values);body.append(card);
        }
        status.textContent='Consultada: '+new Intl.DateTimeFormat('ca-ES',{timeZone:'Europe/Madrid',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(result.at))+' h';
        note.textContent=points.length===3?'Estimació en tres punts del GPX, a l’hora més propera a l’horari previst. El punt intermedi i la seva hora són orientatius. No representa tot el recorregut.':'Només es mostra el punt de sortida; falta el traçat GPX o l’hora d’arribada vàlida.';
      }catch(e){if(run!==runId||!sec.isConnected)return;clear('No s’ha pogut obtenir la previsió. Torna-ho a provar més tard; consulta Meteocat per a informació oficial.');}
    }
    sec.refreshWeather=refresh;return sec;
  }
  function setAlertContext(route){
    const p=document.getElementById('alert-context');if(!p)return;
    if(!route){p.textContent='Mapa oficial vigent per a Catalunya. Consulta les comarques i el dia que t’interessin.';return;}
    const d=daysUntil(route.date),date=new Intl.DateTimeFormat('ca-ES',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(route.date+'T12:00:00Z'));
    const name=route.name+' · '+date+'. ';
    p.textContent=name+(d<0?'El mapa mostra avisos vigents, no els avisos històrics d’aquesta sortida.':d>2?'Encara és massa aviat per consultar els avisos d’aquest dia. El mapa mostra els avisos vigents, no una previsió d’avisos per a la data de la sortida.':'Selecciona '+(d===0?'«Avui»':d===1?'«Demà»':'el tercer dia')+' al mapa oficial i consulta les comarques per on passa el recorregut.');
  }
  function initAlerts(){
    const frame=document.getElementById('meteo-alert-frame'),button=document.getElementById('alert-refresh');if(!frame||!button)return;
    let last=0;
    const refresh=()=>{last=Date.now();frame.src=ALERT_URL;};
    refresh();button.addEventListener('click',refresh);
    setInterval(()=>{if(!document.hidden){if(Date.now()-last>=ALERT_TTL)refresh();const panel=document.querySelector('.weather-panel');if(panel)panel.refreshWeather();}},ALERT_TTL);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(Date.now()-last>=ALERT_TTL)refresh();const panel=document.querySelector('.weather-panel');if(panel)panel.refreshWeather();}});
  }
  return {daysUntil,routePoints,buildRequest,parseForecast,getForecast,weatherText,weatherPanel,setAlertContext,initAlerts};
});
