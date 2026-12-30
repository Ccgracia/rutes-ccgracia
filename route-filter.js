/* Date-only filtering, using the club's local calendar (Europe/Madrid). */
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.CCG_FILTER=api;
})(typeof window!=="undefined"?window:globalThis,function(){
  "use strict";
  const madridDateFormatter=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"});
  function madridDate(now=new Date()){
    const parts=Object.fromEntries(madridDateFormatter.formatToParts(now).map(p=>[p.type,p.value]));
    return parts.year+"-"+parts.month+"-"+parts.day;
  }
  function selectRoutes(routes,mode,today=madridDate()){
    if(mode==="next"){
      const next=routes.filter(r=>r.date>=today).sort((a,b)=>a.date.localeCompare(b.date))[0];
      return next?[next]:[];
    }
    const ordered=routes.slice().sort((a,b)=>a.date.localeCompare(b.date));
    return mode==="all"?ordered:ordered.filter(r=>r.date.slice(0,7)===mode);
  }
  return {madridDate,selectRoutes};
});
