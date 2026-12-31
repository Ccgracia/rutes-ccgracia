/* CCG · Directions derived from the GPX's ordered points, with no external plugin. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;else root.CCG_DIRECTION=api;
})(typeof window==='undefined'?globalThis:window,function(){
  'use strict';
  const EPS=1e-8;
  // Clip a projected line segment to a rectangular viewport (Liang–Barsky).
  function clip(a,b,rect){
    const dx=b.x-a.x,dy=b.y-a.y;
    let lo=0,hi=1;
    for(const [p,q] of [[-dx,a.x-rect.minX],[dx,rect.maxX-a.x],[-dy,a.y-rect.minY],[dy,rect.maxY-a.y]]){
      if(Math.abs(p)<EPS){if(q<0)return null;continue;}
      const t=q/p;
      if(p<0){if(t>hi)return null;lo=Math.max(lo,t);}
      else{if(t<lo)return null;hi=Math.min(hi,t);}
    }
    return hi>=lo?[lo,hi]:null;
  }
  function linePoint(a,b,t){return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};}
  function pointAt(points,distances,d){
    const total=distances.at(-1);
    if(d<=0)return points[0];if(d>=total)return points.at(-1);
    let lo=1,hi=distances.length-1;
    while(lo<hi){const mid=(lo+hi)>>1;if(distances[mid]<d)lo=mid+1;else hi=mid;}
    const i=lo,span=distances[i]-distances[i-1];
    return span>EPS?linePoint(points[i-1],points[i],(d-distances[i-1])/span):points[i];
  }
  // Returns positions and clockwise screen angles in GPX order.
  // Never connects distinct track segments or reverses their point sequence.
  function sampleArrows(segments,project,rect,spacing=96,maxArrows=42){
    const out=[];
    const viewport={minX:rect.minX,maxX:rect.maxX,minY:rect.minY,maxY:rect.maxY};
    for(const segment of segments){
      if(out.length>=maxArrows)break;
      if(!Array.isArray(segment)||segment.length<2)continue;
      const points=segment.map(project);
      if(points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))continue;
      const distances=[0];
      for(let i=1;i<points.length;i++){
        distances.push(distances[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y));
      }
      const total=distances.at(-1);
      if(total<10)continue;
      const initialCount=out.length;
      let fallback=null,visibleLength=0;
      const add=(a,b,t,d)=>{
        const pos=linePoint(a,b,t);
        // Use the short local tangent across consecutive points to reduce GPS jitter.
        const before=pointAt(points,distances,Math.max(0,d-3));
        const after=pointAt(points,distances,Math.min(total,d+3));
        let dx=after.x-before.x,dy=after.y-before.y;
        if(Math.hypot(dx,dy)<.8){dx=b.x-a.x;dy=b.y-a.y;}
        if(Math.hypot(dx,dy)<EPS)return;
        const angle=Math.atan2(dy,dx)*180/Math.PI;
        // Nearby, similarly oriented arrows are redundant. Opposite directions
        // are retained unless exactly superposed, in which case spread them.
        for(const other of out){
          const delta=Math.abs(((angle-other.angle+540)%360)-180);
          const near=Math.hypot(pos.x-other.x,pos.y-other.y);
          if(near<24&&delta<100)return;
          if(near<15&&delta>=100){
            const r=angle*Math.PI/180;
            pos.x-=Math.sin(r)*8;pos.y+=Math.cos(r)*8;
          }
        }
        if(pos.x<viewport.minX-10||pos.x>viewport.maxX+10||pos.y<viewport.minY-10||pos.y>viewport.maxY+10)return;
        out.push({x:pos.x,y:pos.y,angle});
      };
      for(let i=1;i<points.length&&out.length<maxArrows;i++){
        const a=points[i-1],b=points[i],len=distances[i]-distances[i-1];
        if(len<EPS)continue;
        const clipped=clip(a,b,viewport);if(!clipped)continue;
        const [lo,hi]=clipped,visible=(hi-lo)*len;
        if(visible<EPS)continue;
        visibleLength+=visible;
        const mid=(lo+hi)/2,offset=distances[i-1];
        if(!fallback||visible>fallback.visible)fallback={a,b,t:mid,d:offset+mid*len,visible};
        const start=offset+lo*len,end=offset+hi*len,phase=spacing/2;
        let target=phase+Math.max(0,Math.ceil((start-phase-EPS)/spacing))*spacing;
        // Jump directly to visible sample positions even when zoomed deeply.
        while(target<=end+EPS&&out.length<maxArrows){
          add(a,b,Math.max(lo,Math.min(hi,(target-offset)/len)),target);
          target+=spacing;
        }
      }
      if(out.length===initialCount&&visibleLength>=12&&fallback&&out.length<maxArrows){
        add(fallback.a,fallback.b,fallback.t,fallback.d);
      }
    }
    return out;
  }
  function attach(map,L,checkbox){
    const pane=map.createPane('ccgDirections');
    pane.style.zIndex='450';pane.style.pointerEvents='none';pane.setAttribute('aria-hidden','true');
    const layer=L.layerGroup().addTo(map);
    let routes=[],focused=null,pending=false;
    const storageKey='ccgracia-directions-visible';
    try{checkbox.checked=localStorage.getItem(storageKey)!=='false';}catch{checkbox.checked=true;}
    checkbox.disabled=true;
    function draw(){
      pending=false;layer.clearLayers();
      if(!checkbox.checked||!routes.length)return;
      const z=map.getZoom(),b=map.getPixelBounds(),padding=10;
      const rect={minX:b.min.x+padding,maxX:b.max.x-padding,minY:b.min.y+padding,maxY:b.max.y-padding};
      if(rect.minX>=rect.maxX||rect.minY>=rect.maxY)return;
      const ordered=routes.slice().sort((a,b)=>Number(b.id===focused)-Number(a.id===focused));
      const spacing=Math.min(225,96+Math.max(0,ordered.length-1)*12);
      const maximum=Math.max(2,Math.min(42,Math.floor(160/ordered.length)));
      for(const route of ordered){
        const arrows=sampleArrows(route.segments,p=>map.project(L.latLng(p),z),rect,spacing,maximum);
        for(const arrow of arrows){
          const el=document.createElement('span');
          const emphasized=ordered.length===1||route.id===focused;
          el.className='ccg-direction-arrow'+(emphasized?'':' ccg-direction-secondary');
          el.style.setProperty('--direction-color',/^#[0-9a-f]{6}$/i.test(route.color)?route.color:'#002D72');
          el.style.setProperty('--direction-angle',arrow.angle+'deg');
          el.setAttribute('aria-hidden','true');
          const marker=L.marker(map.unproject(L.point(arrow.x,arrow.y),z),{
            pane:'ccgDirections',interactive:false,keyboard:false,zIndexOffset:emphasized?100:0,
            icon:L.divIcon({className:'ccg-direction-icon',html:el,iconSize:[24,24],iconAnchor:[12,12]})
          });
          layer.addLayer(marker);
        }
      }
    }
    function requestDraw(){if(!pending){pending=true;requestAnimationFrame(draw);}}
    checkbox.addEventListener('change',()=>{
      try{localStorage.setItem(storageKey,String(checkbox.checked));}catch{}
      requestDraw();
    });
    map.on('moveend zoomend resize',requestDraw);
    return {
      setRoutes(selected,id){
        routes=selected.filter(r=>r.segments?.some(s=>s.length>1));focused=id;
        checkbox.disabled=routes.length===0;requestDraw();
      }
    };
  }
  return {clip,sampleArrows,attach};
});
