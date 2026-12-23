'use strict';
// The same query plan is used for year counts, the paper list and exports.
const Finder=(()=>{
  const {terms,tags,heads,counts,known}=INDEX;
  const normal=s=>s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9+#\u3400-\u9fff]+/g,' ').trim();
  const han=s=>/[\u3400-\u9fff]/.test(s);
  const label=id=>terms[id][0]||terms[id][1];
  const names=new Map(),chinese=new Map(),words=new Set(INDEX.words),textCache=[];
  const suggestIndex=terms.map(([cn,en,aliases,zh],id)=>{
    for(const v of aliases)names.set(v,id);
    if(id<known) {
      for(const term of [cn,...zh])chinese.set(normal(term),id);
      for(const a of aliases)for(const w of a.split(' '))words.add(w);
    }
    return [normal(cn),...zh.map(normal),...aliases];
  });
  // Machine-translated labels are accepted only when unambiguous. Names in
  // the curated glossary always take precedence over the extended list.
  const autoZH=new Map();
  for(let id=known;id<terms.length;id++){
    const s=normal(terms[id][0]);
    if(han(s)&&s.length>=3&&!chinese.has(s))autoZH.set(s,autoZH.has(s)?undefined:id);
  }
  const byName=k=>han(k)?chinese.get(k)??autoZH.get(k):names.get(k);
  const english=id=>[terms[id][1],...terms[id][4]].join(' · ');
  const byFrequency=Array.from(terms.keys()).sort((a,b)=>counts[b]-counts[a]);
  const chineseTerms=[...chinese.keys()].filter(x=>x.length>=2).sort((a,b)=>b.length-a.length);
  // Resolve mixed Chinese and English only when the glossary can explain it.
  function mixed(x) {
    if(!han(x)||!/[a-z]/.test(x)||x.length>48||byName(x)!==undefined)return x;
    return normal(x.replace(/[a-z0-9+#]+/g,w=>names.get(w)<known?label(names.get(w)):w).replace(/ /g,''));
  }
  function splitChinese(x) {
    if(!han(x)||x.length>48||byName(x)!==undefined)return [x];
    let tail=mixed(x).replace(/^(?:关于|面向|基于)/,''),items=[];
    while(tail){
      const next=chineseTerms.find(k=>tail.startsWith(k));
      if(!next)return [x];
      items.push(next);
      tail=tail.slice(next.length).replace(/^(?:中的|相关的|和|与|的|及)/,'');
    }
    return items.length?items:[x];
  }
  // Keep C++, suffixes like DeepLabV3+, and known labels such as NTU RGB+D.
  function splitAnd(s) {
    if(!/[+＋]/.test(s)||byName(normal(s))!==undefined||/^[“"].*[”"]$/.test(s.trim()))return [s];
    return s.split(/(?<![+＋])[+＋](?![+＋])(?=\s*[^\s+＋])/);
  }
  const lastTerm=input=>splitAnd(input.split(/[|｜]/).pop()).pop().trimStart();
  function nearbyChinese(s) {
    const x=mixed(normal(s));
    if(!/^[\u3400-\u9fff]{4,20}$/.test(x)||byName(x)!==undefined)return [];
    const ids=new Set(chineseTerms.filter(t=>near(x,t)).map(t=>chinese.get(t)));
    return [...ids].filter(id=>counts[id]).sort((a,b)=>counts[b]-counts[a]).slice(0,3);
  }
  function suggestions(input,n=7) {
    const x=normal(lastTerm(input));
    if(!x)return [];
    const local=mixed(x);
    const exact=[],start=[],inside=[];
    for(const id of byFrequency) {
      if(!counts[id])continue;
      const a=suggestIndex[id];
      if(a.includes(x)||a.includes(local))exact.push(id);
      else if(a.some(t=>t.startsWith(x)||t.startsWith(local)))start.push(id);
      else if(x.length>1&&a.some(t=>t.includes(x)||t.includes(local)))inside.push(id);
    }
    if(!exact.length&&!start.length&&!inside.length)return nearbyChinese(x).slice(0,n);
    return [...exact,...start,...inside].slice(0,n);
  }
  // One insertion, deletion, substitution or transposition of adjacent letters.
  function near(a,b) {
    if(Math.abs(a.length-b.length)>1)return false;
    if(a.length>b.length)return near(b,a);
    let i=0;
    while(i<a.length&&a[i]===b[i])i++;
    if(a.length<b.length)return a.slice(i)===b.slice(i+1);
    return a.slice(i+1)===b.slice(i+1)||
      (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
  }
  const repairs=new Map();
  function correct(word) {
    if(word.length<4||word.length>23||!/^[a-z]+$/.test(word)||words.has(word))return word;
    if(!repairs.has(word)){
      const matches=INDEX.words.filter(w=>near(word,w));
      const first=matches.find(w=>w[0]===word[0]&&w.length>=word.length)||matches[0];
      repairs.set(word,first||word);
    }
    return repairs.get(word);
  }
  function query(raw,fuzzy=true) {
    const text=raw.trim(),fixes=new Map(),seen=new Set(),hints=[];
    function term(x,id,prefix=false){
      if(id!==undefined)seen.add(id);
      return {x,id,prefix,forms:id!==undefined?terms[id][2]:[x],cn:han(x)&&id===undefined};
    }
    function parse(s) {
      const x=normal(s);
      if(!x)return [];
      if(!fuzzy||/^[“"].*[”"]$/.test(s.trim()))return [term(x)];
      const expanded=mixed(x);
      if(!s.includes('*')&&byName(expanded)!==undefined)return [term(x,byName(expanded))];
      let chunks=x.split(' ').flatMap(splitChinese);
      const auto=chunks.length<=7&&!s.includes('*');
      if(auto){
        const prev=chunks;
        chunks=prev.map(correct);
        chunks.forEach((a,i)=>{if(a!==prev[i])fixes.set(prev[i],a)});
        const clean=chunks.join(' ');
        if(byName(clean)!==undefined)return [term(clean,byName(clean))];
      }
      const result=[];
      for(let k=0;k<chunks.length;){
        let j=Math.min(k+7,chunks.length),id,phrase;
        for(;j>k;j--){
          phrase=chunks.slice(k,j).join(' ');
          id=byName(phrase);
          if(id!==undefined)break;
        }
        const w=chunks[k];
        const prefix=(k===chunks.length-1&&s.trim().endsWith('*'))||
            (id===undefined&&auto&&w.length>=4&&!han(w)&&!words.has(w));
        if(id!==undefined&&!prefix)result.push(term(phrase,id));
        else {
          if(prefix)hints.push(w+'*');
          result.push(term(w,undefined,prefix));
        }
        k=Math.max(k+1,j);
      }
      return result;
    }
    const groups=text.split(/[|｜]/).map(s=>fuzzy?splitAnd(s).flatMap(parse):parse(s)).filter(c=>c.length);
    const units=groups.flat(),hasChinese=units.some(t=>t.cn);
    return {text,fuzzy,groups,fixes,seen,hints,hasChinese,
      simple:units.length===1?units[0].id:undefined,onlyTags:units.every(t=>t.id!==undefined),
      any:!text};
  }
  function fields(g,i) {
    if(!textCache[g])textCache[g]=[];
    if(textCache[g][i])return textCache[g][i];
    const [title,kw,,,,,old]=PAPERS[g][i];
    const h=' '+normal(title)+(old?' | '+normal(old):'')+' ';
    const k=' '+kw.split('；').map(normal).join(' | ')+' ';
    return textCache[g][i]=[h,k];
  }
  function inText(t,s) {
    if(t.cn)return s.includes(t.x);
    return t.forms.some(w=>s.includes(' '+w+(t.prefix?'':' ')));
  }
  function translatedMatch(g,i,t,field){
    if(!t.cn)return '';
    if(normal(window.ZH?.[g]?.[i]||'').includes(t.x))return '中文译名';
    if(field!=='title'&&normal(window.KEY_ZH?.[g]?.[i]||'').includes(t.x))return '中文关键词';
    return '';
  }
  function matches(q,g,i,field,abs=''){
    if(q.any)return true;
    const topics=(field==='title'?heads:tags)[g][i];
    if(q.simple!==undefined&&topics.includes(q.simple))return true;
    if(!abs&&q.simple!==undefined)return false;
    let normAbs;
    return q.groups.some(parts=>parts.every(t=>{
      if(t.id!==undefined){
        if(topics.includes(t.id))return true;
      }else{
        const [h,k]=fields(g,i);
        if(inText(t,h)||field!=='title'&&inText(t,k))return true;
        if(translatedMatch(g,i,t,field))return true;
      }
      if(abs&&!t.cn){
        if(!normAbs)normAbs=' '+normal(abs)+' ';
        return inText(t,normAbs);
      }
      return false;
    }));
  }
  function why(q,g,i,field,abstractOnly){
    if(q.any)return '';
    if(abstractOnly)return '含摘要命中';
    const a=fields(g,i);
    for(const group of q.groups) {
      const words=[];
      for(const t of group) {
        const match=t.forms.find(x=>a[0].includes(t.cn?x:' '+x+(t.prefix?'':' ')));
        const kw=field!=='title'&&t.forms.find(x=>a[1].includes(t.cn?x:' '+x+(t.prefix?'':' ')));
        if(match||kw)words.push((match?'题名':'关键词')+' · '+(match||kw));
        else if(translatedMatch(g,i,t,field))words.push(translatedMatch(g,i,t,field)+' · '+t.x);
      }
      if(words.length===group.length)return [...new Set(words)].join('　');
    }
    return '';
  }
  return {label,normal,byName,suggestions,lastTerm,nearbyChinese,near,query,fields,matches,why,english};
})();
