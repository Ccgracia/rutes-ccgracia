/* Club-managed group registry: local CSV or optional published Grups sheet. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./sheet-sync.js'),{});
  else root.CCG_GROUPS=factory(root.CCG_SHEET,root);
})(typeof window!=='undefined'?window:globalThis,function(sheet,root){
  'use strict';
  const base=[
    {id:'super-a',name:'Super A',csvUrl:'https://docs.google.com/spreadsheets/d/e/2PACX-1vS9-bvc8-hadaDpRDppLZHrgebRMwHbU453wW7yddeMy1tHN46zF0bv4ZLovqSs9jq_pzxdGMt7bOod/pub?gid=6926319&single=true&output=csv'},
    {id:'super-b',name:'Super B',csvUrl:sheet.URL_CSV}
  ];
  function sheetURL(raw){
    const u=new URL(String(raw).trim());
    if(u.protocol!=='https:'||u.hostname!=='docs.google.com'||u.username||u.password||u.port||
      !/^\/spreadsheets\/d\/e\/[A-Za-z0-9_-]+\/pub$/.test(u.pathname)||
      u.searchParams.get('output')!=='csv'||!/^\d+$/.test(u.searchParams.get('gid')||''))throw Error('Enllaç CSV publicat no vàlid');
    return u.href;
  }
  function parseGroups(csv){
    const rows=sheet.csvRows(csv);
    if(!rows.length||rows.length>41)throw Error('Llista de grups no vàlida');
    const header=rows.shift().map(sheet.normalize);
    const idx=['ID grup','Nom del grup','CSV de Google Sheets'].map(h=>header.indexOf(sheet.normalize(h)));
    if(idx.some(i=>i<0))throw Error('Falten les capçaleres de Grups');
    const out=[],seen=new Set();
    for(const row of rows){
      const [id,name,url]=idx.map(i=>(row[i]??'').trim());
      if(!id&&!name&&!url)continue;
      if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)||id.length>40||seen.has(id)||!name||name.length>60)throw Error('Dades de grup no vàlides');
      seen.add(id);out.push({id,name,csvUrl:sheetURL(url)});
    }
    if(!out.length)throw Error('Cap grup disponible');return out;
  }
  function groupURL(id,url,groups){
    if(id!==''&&!groups.some(g=>g.id===id))return null;
    const target=new URL(url);
    if(id)target.searchParams.set('grup',id);else target.searchParams.delete('grup');
    return target.href;
  }
  function groupFor(url,groups){return groups.find(g=>g.id===new URL(url).searchParams.get('grup'))||null;}
  async function getText(url){
    const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),10000);
    try{const response=await fetch(url,{cache:'no-store',credentials:'omit',signal:ctrl.signal});if(!response.ok)throw Error('HTTP '+response.status);return await response.text();}finally{clearTimeout(timeout);}
  }
  async function init(){
    let groups=base,warning='';
    try{groups=parseGroups(await getText('grups.csv'));}catch(e){warning='No s’ha pogut llegir el fitxer de grups. Es mostren els grups inicials.';}
    try{
      const lines=(await getText('grups-url.txt')).split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#'));
      if(lines.length){
        if(lines.length!==1)throw Error('Introduïu un únic enllaç CSV');
        const url=sheetURL(lines[0]);
        try{
          const text=await getText(url);groups=parseGroups(text);
          try{root.localStorage.setItem('ccgracia-registry:'+url,text);}catch{}
          warning='';
        }catch(e){
          try{const cached=root.localStorage.getItem('ccgracia-registry:'+url);if(cached)groups=parseGroups(cached);}catch{}
          warning='No s’han pogut actualitzar els grups del full. Es mostren les últimes dades disponibles.';
        }
      }
    }catch(e){warning='Comproveu el fitxer grups-url.txt. Es mostren els grups disponibles.';}
    const configured=groups.map(g=>({...g,routes:g.id==='super-a'?(root.CCG_ROUTES_SUPER_A||[]):g.id==='super-b'?(root.CCG_ROUTES||[]):[],cacheKey:'ccgracia-autonoma-v1:'+g.id+':'+g.csvUrl}));
    return {groups:configured,activeGroup:groupFor(root.location.href,configured),groupURL:(id,url)=>groupURL(id,url,configured),warning};
  }
  return {init,parseGroups,sheetURL,groupURL,groupFor,base};
});
