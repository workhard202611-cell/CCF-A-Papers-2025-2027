'use strict';
const Trends=(()=>{
  const groups=META.groups,years=[2025,2026,2027];
  const all=groups.map((_,i)=>i).filter(g=>!groups[g][3]);
  const count=gs=>gs.reduce((v,g)=>v+PAPERS[g].length,0);
  const venue=g=>groups[g][1];
  const lists=new Map();
  function coverage(area,conf,start,shared) {
    const scoped=all.filter(g=>(!area||groups[g][2]===area)&&(!conf||venue(g)===conf));
    const byYear=years.map(y=>scoped.filter(g=>groups[g][0]===y));
    const a=start-2025,b=a+1;
    const vs=new Set(byYear[a].map(venue).filter(v=>byYear[b].some(g=>venue(g)===v)));
    const common=byYear.map(gs=>gs.filter(g=>vs.has(venue(g))));
    const cohort=shared?common:byYear;
    const qty=cohort.map(count),available=byYear.map(count);
    return {start,a,b,shared,cohort,byYear,vs,qty,available,canCompare:!!(qty[a]&&qty[b]),matched:vs.size===cohort[a].length&&vs.size===cohort[b].length};
  }
  function frequencies(groups,titleOnly) {
    const k=groups.join(',')+(titleOnly?'t':'');
    if(lists.has(k))return lists.get(k);
    const table=titleOnly?INDEX.heads:INDEX.tags;
    const f=new Uint32Array(INDEX.terms.length);
    for(const g of groups)for(const topics of table[g])for(const id of topics)f[id]++;
    if(lists.size>=9)lists.delete(lists.keys().next().value);
    lists.set(k,f);return f;
  }
  function rank(c,tab,maxBefore,minNow,titleOnly,knownOnly,within=null) {
    const {a,b,qty,cohort}=c;
    if(!qty[b]||(!c.canCompare&&tab!=='freq'))return [];
    const f0=within?within.byYear[a]:frequencies(cohort[a],titleOnly);
    const f1=within?within.byYear[b]:frequencies(cohort[b],titleOnly);
    const rows=[],n=knownOnly?INDEX.known:f1.length;
    for(let id=0;id<n;id++) {
      if(within?.exclude.has(id))continue;
      const before=qty[a]?f0[id]:null,now=f1[id];
      const delta=c.canCompare?100*(now/qty[b]-before/qty[a]):null;
      if(!now)continue;
      if(tab!=='freq'&&(delta<=0||now<minNow||now<=before))continue;
      if(tab==='new'&&before>maxBefore)continue;
      rows.push({id,before,now,delta});
    }
    return rows.sort((x,y)=>(tab==='freq'?y.now-x.now:0)||y.delta-x.delta||y.now-x.now||x.id-y.id);
  }
  function details(c,q,field,extra) {
    const {a,b,qty,cohort}=c;
    const counts=[0,0,0],places=new Map(),byYear=years.map(()=>new Uint32Array(INDEX.terms.length)),co=byYear[b],absOnly=[0,0,0];
    const table=field==='title'?INDEX.heads:INDEX.tags;
    for(const [k,gs] of cohort.entries()){
      for(const g of gs){
        const v=venue(g);
        if(!places.has(v))places.set(v,{v,n:[null,null,null],qty:[0,0,0]});
        const p=places.get(v);p.n[k]=0;p.qty[k]=PAPERS[g].length;
        for(let i=0;i<PAPERS[g].length;i++) {
          if(!Finder.matches(q,g,i,field)){
            if(!extra?.[g]?.[i])continue;
            absOnly[k]++;
          }
          counts[k]++;p.n[k]++;
          for(const t of table[g][i])byYear[k][t]++;
        }
      }
    }
    const share=counts.map((n,i)=>qty[i]?n*100/qty[i]:null);
    const delta=c.canCompare?share[b]-share[a]:null;
    const related=[];
    for(let id=0;id<co.length;id++)if(co[id]&&!q.seen.has(id))related.push({id,n:co[id]});
    related.sort((x,y)=>y.n-x.n||x.id-y.id);
    const venues=[...places.values()].sort((x,y)=>y.n[b]-x.n[b]||y.n[a]-x.n[a]||x.v.localeCompare(y.v));
    // A trend can use a much smaller cohort than the whole library. Quantify
    // the difference without loading more abstracts than requested.
    let omitted=0;
    if(c.shared&&!q.any&&field!=='abstract'){
      for(const gs of c.byYear)for(const g of gs){
        if(c.vs.has(venue(g)))continue;
        for(let i=0;i<PAPERS[g].length;i++)if(Finder.matches(q,g,i,field))omitted++;
      }
    }
    return {counts,share,delta,related,venues,absOnly,byYear,exclude:q.seen,omitted};
  }
  return {coverage,rank,details,years};
})();
