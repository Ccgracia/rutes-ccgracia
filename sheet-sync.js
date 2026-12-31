/* Public Google Sheets CSV: the schedule is editable; GPX files are loaded independently from the club hosting. */
(function(root,factory){
  const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CCG_SHEET=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const URL_CSV='https://docs.google.com/spreadsheets/d/e/2PACX-1vS9-bvc8-hadaDpRDppLZHrgebRMwHbU453wW7yddeMy1tHN46zF0bv4ZLovqSs9jq_pzxdGMt7bOod/pub?gid=1176436404&single=true&output=csv';
  const HEADERS=['ID ruta (no modificar)','Data','Destinació','Distància (km)','Desnivell (m)','Velocitat aproximada (km/h)','Hora de sortida','Hora aproximada d’arribada','Anada','Tornada','Enllaç Ride with GPS'];
  const normalize=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,"'").trim().toLowerCase().replace(/\s+/g,' ');
  function csvRows(text){
    if(typeof text!=='string'||text.length>2e6)throw Error('CSV no vàlid');
    text=text.replace(/^\uFEFF/,'');
    const rows=[];let row=[],cell='',quoted=false,closed=false;
    function pushCell(){row.push(cell);cell='';closed=false;}function pushRow(){pushCell();rows.push(row);row=[];}
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
      if(c===',' ){pushCell();continue;}
      if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;pushRow();continue;}
      if(c==='"'&&!cell&&!closed){quoted=true;continue;}
      if(closed||c==='"')throw Error('CSV mal format');
      cell+=c;
    }
    if(quoted)throw Error('CSV incomplet');if(cell||row.length||closed)pushRow();
    return rows.filter(r=>r.some(c=>c.trim()));
  }
  function parseDate(s){
    s=s.trim();let y,m,d;let a=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);if(a){[,y,m,d]=a;}else{a=/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(s);if(!a)throw Error('Data no vàlida');[,d,m,y]=a;}
    const date=new Date(Date.UTC(+y,+m-1,+d));if(+y<2027||+y>2099||date.getUTCFullYear()!==+y||date.getUTCMonth()!==+m-1||date.getUTCDate()!==+d)throw Error('Data no vàlida');
    return `${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
  }
  function number(s,integer=false){
    s=s.trim().replace(/[\s\u00A0\u202F]/g,'');if(!s)throw Error('Falta una dada numèrica');
    if(s.includes(',')){s=s.replace(/\./g,'').replace(',','.');}else if(integer&&/^\d{1,3}(\.\d{3})+$/.test(s)){s=s.replace(/\./g,'');}
    if(!/^\d+(?:\.\d+)?$/.test(s))throw Error('Nombre no vàlid');const n=Number(s);if(!Number.isFinite(n)||n<0||n>100000||(integer&&!Number.isInteger(n)))throw Error('Nombre no vàlid');return n;
  }
  function time(s){
    const a=/^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(s.trim());if(!a||+a[1]>23||+a[2]>59)throw Error('Hora no vàlida');return a[1].padStart(2,'0')+':'+a[2];
  }
  function safeLink(s){
    s=s.trim();if(!s)return '';let url;try{url=new URL(s);}catch{throw Error('Enllaç no vàlid');}
    if(url.protocol!=='https:'||!['ridewithgps.com','www.ridewithgps.com'].includes(url.hostname)||url.username||url.password)throw Error('Enllaç Ride with GPS no vàlid');return url.href;
  }
  const SUNRISE_HEADER='Salida del sol';
  const GPX_HEADER='GPX';
  const fields=['id','date','name','distance','elevation','speed','departure','arrival','outbound','return','url','sunrise','gpxFile'];
  function optionalTime(value){if(!value)return '';try{return time(value);}catch{return '';}}
  function parseSchedule(text){
    const rows=csvRows(text);if(rows.length<1||rows.length>6001)throw Error('Full buit o massa gran');
    const header=rows.shift().map(normalize),idx=HEADERS.map(h=>header.indexOf(normalize(h)));
    const gpxIdx=header.findIndex(h=>['GPX','Arxiu GPX','Archivo GPX'].map(normalize).includes(h));
    const sunriseIdx=header.findIndex(h=>[SUNRISE_HEADER,'Sortida del sol','Hora de sortida del sol','Hora de salida del sol'].map(normalize).includes(h));
    if(idx.some(i=>i<0)||new Set(idx).size!==idx.length)throw Error('Capçaleres del full no vàlides');
    const ids=new Set(),out=[];
    for(const row of rows){
      const get=i=>(row[idx[i]]??'').trim();const id=get(0);
      // Future placeholders may already have a stable ID, date, sunrise or GPS link.
      // A route without destination, metrics, times or itinerary is not scheduled yet.
      if([2,3,4,5,6,7,8,9].every(i=>!get(i)))continue;
      if(!/^\d{8}$/.test(id)||ids.has(id))throw Error('ID duplicat o no vàlid: '+id);ids.add(id);
      const name=get(2);if(!name||name.length>200)throw Error('Falta la destinació');
      const distance=number(get(3)),elevation=number(get(4),true),speed=get(5)?number(get(5)):null;
      if(distance<=0||distance>1500||elevation>20000||(speed!==null&&(speed<=0||speed>100)))throw Error('Mètrica no vàlida');
      const outbound=get(8),ret=get(9);if(outbound.length>10000||ret.length>10000)throw Error('Itinerari massa llarg');
      out.push({id,date:parseDate(get(1)),name,distance,elevation,speed,departure:time(get(6)),arrival:time(get(7)),outbound,return:ret,url:safeLink(get(10)),sunrise:optionalTime((row[sunriseIdx]??'').trim()),gpxFile:(row[gpxIdx]??'').trim()});
    }
    // An intentionally empty schedule is valid if the required headers are present.
    return out.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
  }
  // GPX is a filename in the site's gpx folder, not a Drive share link.
  function gpxName(value){
    const s=String(value??'').trim().replace(/^gpx\//i,'');
    if(!s||s==='-')return '';
    if(s.length>200||s.startsWith('.')||/[\/\\:?*<>|"\x00-\x1f#%]/.test(s)||!/\.gpx$/i.test(s))throw Error('Nom GPX no vàlid');
    return s;
  }
  function mergeSchedule(schedule,bundled){
    const originals=new Map(bundled.map(r=>[r.id,r]));
    const colors=['#1261d6','#bc4726','#467e40','#8a4db3','#008084','#a76b16'];
    return schedule.map((r,i)=>{
      const old=originals.get(r.id);let gpx='',gpxError=false;
      try{gpx=r.gpxFile?gpxName(r.gpxFile):gpxName(old?.gpx||'');}catch{gpxError=true;}
      return {...r,gpxFile:r.gpxFile||'',color:old?.color||colors[i%colors.length],gpx,gpxError,
        segments:[],profile:[],trackInfo:gpx&&gpx===old?.gpx?old.trackInfo||null:null};
    });
  }
  function metadata(routes){return routes.map(r=>Object.fromEntries(fields.map(k=>[k,r[k]])));}
  async function fetchSchedule(csvUrl=URL_CSV){
    const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),12000);
    try{const response=await fetch(csvUrl,{credentials:'omit',cache:'no-store',signal:ctrl.signal});if(!response.ok)throw Error('HTTP '+response.status);return parseSchedule(await response.text());}finally{clearTimeout(timeout);}
  }
  return {parseSchedule,mergeSchedule,metadata,fetchSchedule,csvRows,normalize,gpxName,HEADERS,SUNRISE_HEADER,GPX_HEADER,URL_CSV};
});
