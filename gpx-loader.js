/* Read the public GPX file directly from the site's gpx folder. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;else root.CCG_GPX=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const limit=25*1024*1024;
  function haversine(a,b){
    const rad=Math.PI/180,p=a[0]*rad,q=b[0]*rad,dlat=q-p,dl=(b[1]-a[1])*rad;
    return 12742.0176*Math.asin(Math.sqrt(Math.min(1,Math.sin(dlat/2)**2+Math.cos(p)*Math.cos(q)*Math.sin(dl/2)**2)));
  }
  function children(el,name){return Array.from(el.children).filter(x=>x.localName===name);}
  function parseTrack(text,Parser=DOMParser){
    if(typeof text!=='string'||text.length>limit||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('GPX no vàlid o massa gran');
    const doc=new Parser().parseFromString(text,'application/xml');
    if(doc.documentElement?.localName!=='gpx'||doc.getElementsByTagNameNS('*','parsererror').length)throw Error('Arxiu GPX no vàlid');
    let segments=[],profile=[],distance=0,total=0;
    for(const [container,point] of [['trkseg','trkpt'],['rte','rtept']]){
      for(const seg of Array.from(doc.getElementsByTagNameNS('*',container))){
        const points=children(seg,point).map(p=>{
          if(!p.hasAttribute('lat')||!p.hasAttribute('lon'))throw Error('Coordenades GPX no vàlides');
          const lat=Number(p.getAttribute('lat')),lon=Number(p.getAttribute('lon'));
          if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw Error('Coordenades GPX no vàlides');
          const elevation=children(p,'ele')[0]?.textContent?.trim(),ele=elevation?Number(elevation):null;
          return [lat,lon,Number.isFinite(ele)?ele:null];
        });
        total+=points.length;if(total>250000)throw Error('Massa punts GPX');
        if(points.length<2)continue;
        segments.push(points.map(p=>[p[0],p[1]]));
        points.forEach((p,i)=>{if(i)distance+=haversine(points[i-1],p);if(p[2]!==null)profile.push([distance,p[2]]);});
      }
    }
    if(!segments.length||distance<=0)throw Error('El GPX no conté cap recorregut');
    const stride=Math.max(1,Math.ceil(profile.length/450)),sample=profile.filter((_,i)=>i%stride===0);
    if(profile.length&&sample.at(-1)!==profile.at(-1))sample.push(profile.at(-1));
    return {segments,profile:sample,distance};
  }
  async function fetchTrack(filename){
    const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),20000);
    try{
      const response=await fetch('gpx/'+encodeURIComponent(filename),{signal:ctrl.signal,credentials:'omit',cache:'no-cache'});
      if(!response.ok)throw Error('GPX HTTP '+response.status);
      const n=Number(response.headers.get('content-length'));if(n>limit)throw Error('GPX massa gran');
      return parseTrack(await response.text());
    }finally{clearTimeout(timeout);}
  }
  return {haversine,parseTrack,fetchTrack};
});
