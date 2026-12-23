'use strict';
const $=id=>document.getElementById(id);
const num=n=>n==null?'—':n.toLocaleString('zh-CN');
const pct=n=>n==null?'—':n===0?'0%':n<0.01?'<0.01%':(+n.toFixed(2))+'%';
const signed=(n,d=2)=>n==null?'—':(n>0?'+':n<0?'−':'')+(Math.abs(n)>0&&Math.abs(n)<10**-d?'<0.01':Number(Math.abs(n).toFixed(d)).toLocaleString('zh-CN'));
const el=(tag,cl='',s='')=>{const e=document.createElement(tag);e.className=cl;e.textContent=s;return e};
const btn=(s,fn,cl='linkbutton')=>{const e=el('button',cl,s);e.type='button';e.onclick=fn;return e};
const link=(s,url)=>{const e=el('a','',s);e.href=url;e.target='_blank';e.rel='noopener noreferrer';return e};
const val=id=>$(id).value;
const option=id=>$(id).selectedOptions[0]?.textContent||'';
const integer=id=>Math.max(+$(id).min,Math.min(+$(id).max,Math.floor(+val(id)||0)));
const icon=name=>{
 const e=document.createElementNS('http://www.w3.org/2000/svg','svg'),u=document.createElementNS(e.namespaceURI,'use');
 e.setAttribute('class','ico');e.setAttribute('aria-hidden','true');u.setAttribute('href','#i-'+name);e.append(u);return e;
};
const sectionTitle={trends:'研究热点与趋势',papers:'论文检索',stats:'会议统计'};
let tab='trends',ranking='new',measure='n',rankPage=0,page=0,epoch=0,delay;
let coverage,rankingRows=[],activeQuery,stats,extraMatches,restricted=null,selected=[],total=0;
const pageSize=40,rankSize=10,loading=new Map(),recent=[],years=Trends.years;
window.ABSTRACTS=[];
function getAbs(g){
 if(ABSTRACTS[g])return Promise.resolve(ABSTRACTS[g]);
 if(!loading.has(g)){
   const job=new Promise((ok,no)=>{
    const script=document.createElement('script');script.src='检索数据/a'+g+'.js';
    function done(){
      script.remove();loading.delete(g);
      if(!ABSTRACTS[g]){no(Error('无法读取本地摘要'));return}
      recent.push(g);
      if(recent.length>3)delete ABSTRACTS[recent.shift()];
      ok(ABSTRACTS[g]);
    }
    script.onload=done;script.onerror=done;document.head.append(script);
   });
   loading.set(g,job);
 }
 return loading.get(g);
}
let absKey='',absResults=[];
async function scan(q,groups,turn){
 if(val('field')!=='abstract'||q.any)return null;
 const key=JSON.stringify([q.text,q.fuzzy]);
 if(absKey!==key){absKey=key;absResults=[]}
 const work=groups.filter(g=>!absResults[g]);
 const bar=$('busy');
 for(let j=0;j<work.length;j++){
   const g=work[j];
   bar.hidden=false;
   bar.textContent='正在检索英文摘要　'+(j+1)+' / '+work.length+'　'+META.groups[g][4]+'　·　更改检索条件即可停止';
   const rows=await getAbs(g);
   if(turn!==epoch)return null;
   const more=new Uint8Array(rows.length);
   for(let i=0;i<rows.length;i++)if(rows[i]&&!Finder.matches(q,g,i,'kw')&&Finder.matches(q,g,i,'kw',rows[i]))more[i]=1;
   absResults[g]=more;
 }
 return absResults;
}
function areaOptions(){
 const last=val('venue');
 const options=META.chart.filter(v=>!val('area')||v[2]===val('area')).map(v=>v[0]).sort((a,b)=>a.localeCompare(b,'en'));
 $('venue').replaceChildren(new Option('全部会议',''),...options.map(v=>new Option(v,v)));
 if(options.includes(last))$('venue').value=last;
}
function switchTab(next){
 tab=next;
 for(const [t,id] of Object.entries({trends:'trends',papers:'search',stats:'stats'})){
  $(id).hidden=t!==tab;$(t+'Tab').setAttribute('aria-selected',String(t===tab));
 }
 $('heading').textContent=sectionTitle[tab];
 document.title=sectionTitle[tab]+' · CCF A 类会议论文库';
 $('tools').hidden=tab==='stats';
 document.querySelector('.paperFilters').hidden=tab!=='papers';
 document.querySelector('.trendFilters').hidden=tab!=='trends';
 $('tools').classList.toggle('papers',tab==='papers');
 $('submit').textContent=tab==='papers'?'查找论文':'查看趋势';
 $('q').placeholder=tab==='papers'?'输入题名、关键词或研究方向':'输入中文方向、英文关键词或缩写，例如 智能体记忆、GNN';
 hideSuggest();
}
function press(id,value){
 for(const b of $(id).querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.value===value));
}
function reset(next=tab,y='',v='',scope='main'){
 $('tools').reset();areaOptions();$('venue').value=v;$('year').value=y;$('scope').value=scope;
 $('pair').value='2026';$('maxBefore').value=5;$('minNow').value=10;$('dictionary').value='known';
 ranking='new';measure='n';rankPage=0;restricted=null;$('within').checked=false;
 switchTab(next);update();
}
function scopeGroups(){
 const scope=val('scope')==='program'?'program':val('scope')==='extra';
 return META.groups.map((_,g)=>g).filter(g=>{
   const [y,v,a,s]=META.groups[g];
   return s===scope&&(!val('year')||String(y)===val('year'))&&(!val('venue')||v===val('venue'))&&
      (!val('area')||a===val('area'))&&(!restricted||restricted.has(v));
 });
}
function paging(id,p,n,go){
 const div=$(id);div.replaceChildren();
 if(n<2)return;
 const prev=btn('上一页',()=>go(p-1),'button'),next=btn('下一页',()=>go(p+1),'button');
 prev.disabled=p===0;next.disabled=p+1===n;
 div.append(prev,el('span','',num(p+1)+' / '+num(n)),next);
}
function pick(id,focus=false){
 $('q').value=id<INDEX.known?Finder.label(id):INDEX.terms[id][1];
 $('mode').value='fuzzy';if($('within').checked)rankPage=0;hideSuggest();update();
 if(focus&&window.innerWidth<970)document.querySelector('.trend').scrollIntoView({block:'start'});
}
function pickRank(id){
 if(!$('within').checked)return pick(id,true);
 const q=activeQuery;
 const phrase=id<INDEX.known?Finder.label(id):INDEX.terms[id][1];
 const parts=q.text.split(/[|｜]/).map(s=>s.trim()).filter(Boolean);
 $('q').value=parts.map(v=>(q.fuzzy?v:'"'+v+'"')+' + '+phrase).join(' | ');
 $('mode').value='fuzzy';$('within').checked=false;rankPage=0;
 hideSuggest();update();
 if(window.innerWidth<970)document.querySelector('.trend').scrollIntoView({block:'start'});
}
function showHints(q){
 const box=$('hints');box.replaceChildren();
 if(q.any){
  box.append(el('span','','试试'));
  for(const x of ['智能体记忆','世界模型','检索增强生成','图神经网络','联邦学习']){
   box.append(btn(x,()=>pick(Finder.byName(x)),'chip'));
  }
 }else{
  if(!q.fuzzy)box.append(el('span','','精确短语 · 不展开别名'));
  else {
   if(q.fixes.size){
     box.append(el('span','corrected','拼写纠正　'+[...q.fixes].map(([x,y])=>x+' → '+y).join('，')));
     box.append(btn('按原词搜索',()=>{$('mode').value='exact';hideSuggest();update()},'clearText'));
   }
   if(q.hints.length)box.append(el('span','','按词首匹配 '+q.hints.join('、')));
   if(q.hasChinese){
     const near=Finder.nearbyChinese(q.text);
     if(near.length){
       box.append(el('span','','相近术语'));
       for(const id of near)box.append(btn(Finder.label(id),()=>pick(id),'chip'));
     }
     box.append(el('span','',val('field')==='title'?'中文片段会同时检索题名译文':'中文片段会同时检索题名和关键词译文'));
   }
   if(q.seen.size){
     box.append(el('span','','识别为'));
     for(const id of [...q.seen].slice(0,5)){
       const [cn,en,aliases]=INDEX.terms[id];
       const chip=btn((cn?cn+' · ':'')+en,()=>pick(id),'chip chosen');
       chip.title='匹配写法　'+aliases.join(' / ');box.append(chip);
     }
   }
   if(!box.childNodes.length)box.append(el('span','','空格连接多个条件，竖线 | 表示任选其一'));
  }
  box.append(btn('清除检索词',()=>{$('q').value='';hideSuggest();update()},'clearText'));
 }
}
function suggestions(){
 const box=$('suggest');box.replaceChildren();hideSuggest();
 if(val('mode')!=='fuzzy'||!val('q').trim()||document.activeElement!==$('q'))return;
 for(const id of Finder.suggestions(val('q'))){
   const [cn,en]=INDEX.terms[id];
   const b=btn('',()=>{
     const input=val('q'),prefix=input.slice(0,input.length-Finder.lastTerm(input).length);
     $('q').value=prefix+(id<INDEX.known?Finder.label(id):en);
     hideSuggest();update();
   },'suggestion');
   b.id='sg-'+id;b.setAttribute('role','option');b.tabIndex=-1;
   b.onmousedown=e=>e.preventDefault();
   b.append(el('strong','',cn||en),el('span','',cn?en:''),el('small','',id<INDEX.known?'精选':'词表'));
   box.append(b);
 }
 if(box.childElementCount){box.hidden=false;$('q').setAttribute('aria-expanded','true')}
}
let highlighted=-1;
function hideSuggest(){
 highlighted=-1;$('suggest').hidden=true;$('q').setAttribute('aria-expanded','false');$('q').removeAttribute('aria-activedescendant');
}
function navigate(e){
 if(e.isComposing)return;
 const list=$('suggest');
 if(e.key==='Escape'&&!list.hidden){e.preventDefault();hideSuggest();return}
 if(e.key==='Enter'){
   e.preventDefault();
   if(highlighted>=0&&!list.hidden)list.children[highlighted].click();
   else{hideSuggest();update()}
 }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   if(list.hidden)suggestions();
   if(list.hidden)return;
   e.preventDefault();
   const n=list.childElementCount;
   highlighted=(highlighted+(e.key==='ArrowDown'?1:highlighted===-1?0:-1)+n)%n;
   for(const [i,b] of [...list.children].entries())b.setAttribute('aria-selected',String(i===highlighted));
   $('q').setAttribute('aria-activedescendant',list.children[highlighted].id);
 }
}
function dataScope(){
 const args=[val('area'),val('venue'),+val('pair')];
 const c=Trends.coverage(...args,$('shared').checked);
 if(c.shared&&!c.vs.size){
   const fallback=Trends.coverage(...args,false);
   fallback.fallback=true;fallback.canCompare=false;return fallback;
 }
 return c;
}
function showCoverage(c){
 const {a,b,cohort,qty}=c,box=$('coverage');
 box.replaceChildren(icon('info'));
 const spans=el('span');
 const fmt=k=>years[k]+' 年 '+(qty[k]?num(qty[k])+' 篇':'未收录');
 const label=c.fallback?'没有共同会议，按各年可用数据展示':c.shared?'共同收录的 '+c.vs.size+' 个会议':'各年已收录会议';
 const scope=btn(label,()=>showSources(),'scopeLink');
 scope.title='查看各会议分母';
 spans.append(scope,'　'+fmt(a)+'　/　'+fmt(b));
 if(!c.matched&&c.canCompare)spans.append(el('span','warntext','　两年会议范围不同，增幅需谨慎解读'));
 if(b===2&&qty[2])spans.append(el('span','caution','2027 仅部分批次'));
 else if(!qty[b]||!qty[a])spans.append(el('span','warntext','　缺少一年数据，暂不计算增幅'));
 else if(cohort[2].length<cohort[b].length)spans.append(el('span','caution','2027 仅供参考'));
 box.append(spans);
}
function choosePair(){
 const c=Trends.coverage(val('area'),val('venue'),+val('pair'),true);
 if(c.vs.size)return;
 const other=+val('pair')===2026?2025:2026;
 if(Trends.coverage(val('area'),val('venue'),other,true).vs.size)$('pair').value=String(other);
}
async function update(){
 clearTimeout(delay);const turn=++epoch;
 $('busy').hidden=true;
 document.body.classList.remove('pending');
 if(tab==='stats')return;
 let q=Finder.query(val('q'),val('mode')==='fuzzy');
 showHints(q);
 const trend=tab==='trends',field=val('field');
 let subset=null;
 const c=dataScope();coverage=c;
 if(trend){
   showCoverage(c);
   $('withinLabel').hidden=q.any||field==='abstract';
   if($('withinLabel').hidden)$('within').checked=false;
   if($('within').checked)subset=Trends.details(c,q,field,null);
   rankingRows=Trends.rank(c,ranking,integer('maxBefore'),integer('minNow'),field==='title',val('dictionary')==='known',subset);
   if(q.any){
     const demo=Finder.byName('智能体记忆');
     const first=ranking==='new'&&rankingRows.slice(0,rankSize).some(o=>o.id===demo)?demo:rankingRows[0]?.id;
     if(first!==undefined)q=Finder.query(INDEX.terms[first][1]);
   }
   renderRanking(q);
 }
 const groups=trend?c.cohort.flat():scopeGroups();
 const scanRequired=field==='abstract'&&!q.any;
 if(scanRequired)document.body.classList.add('pending');
 try{
   const extra=scanRequired?await scan(q,groups,turn):null;
   if(turn!==epoch)return;
   extraMatches=extra;activeQuery=q;
   $('busy').hidden=true;
   if(trend){
     stats=subset||Trends.details(c,q,field,extra);
     drawTrend();
   }else selectPapers(groups,q,field,extra);
 }catch(err){
   if(turn!==epoch)return;
   console.error(err);
   $('busy').hidden=false;
   $('busy').textContent='读取本地数据失败，结果未更新。请检查“检索数据”文件夹，或切换回题名和关键词。';
 }finally{if(turn===epoch)document.body.classList.remove('pending')}
}
function renderRanking(q){
 const c=coverage,a=c.start,b=a+1,freq=ranking==='freq';
 press('rankingTabs',ranking);
 $('beforeLabel').hidden=ranking!=='new';$('nowLabel').hidden=freq;
 $('beforeYear').textContent=a;$('nowYear').textContent=b;
 $('ordering').textContent=freq?'按 '+b+' 年命中篇数排序':'按占比增幅排序';
 const body=$('rankBody');body.replaceChildren();
 $('rankHead').replaceChildren(...['#','研究方向',String(a),String(b),'占比变化'].map(s=>el('span','',s)));
 if(rankPage*rankSize>=rankingRows.length)rankPage=0;
 const ceiling=Math.max(0.01,Math.abs(rankingRows[0]?.delta||0));
 for(const [i,r] of rankingRows.slice(rankPage*rankSize,(rankPage+1)*rankSize).entries()){
   const {id,before,now,delta}=r,[cn,en,aliases]=INDEX.terms[id];
   const row=btn('',()=>pickRank(id),'rankline rankitem'),place=rankPage*rankSize+i+1;
   row.setAttribute('aria-pressed',String(q.simple===id));
   row.title=($('within').checked?'与当前检索词同时匹配 ':'检索 ')+aliases.join(' / ');row.dataset.term=id;
   const title=el('span','rankword');
   title.append(el('b','',cn||en));
   if(cn)title.append(el('small','',en));
   const deltaBox=el('span','delta '+(delta<0?'down':''),delta===null?'—':signed(delta)+' pp');
   if(delta!==null){
     deltaBox.title='占比变化 '+signed(delta)+' 个百分点';
     const meter=el('i');meter.style.width=Math.min(100,Math.abs(delta)*100/ceiling)+'%';deltaBox.append(meter);
   }
   row.append(el('span','rankno',place),title,el('span','prev',num(before)),el('b','now',num(now)),deltaBox);
   body.append(row);
 }
 if(!rankingRows.length){
   const empty=el('div','empty',!c.qty[c.b]?'后一年没有已收录的记录。':!c.canCompare?'缺少两年可比较的数据。':'当前条件下没有符合门槛的词。');
   if(!freq&&c.qty[c.b])empty.append(btn('查看高频热词',()=>setRanking('freq')));
   if(c.start===2026&&!c.qty[c.b])empty.append(btn('比较 2025 与 2026 年',()=>{$('pair').value='2025';rankPage=0;update()}));
   body.append(empty);
 }
 $('rankTotal').textContent='共 '+num(rankingRows.length)+' 个方向';
 paging('rankNav',rankPage,Math.ceil(rankingRows.length/rankSize),p=>{
   rankPage=p;renderRanking(activeQuery);
   if(document.querySelector('.ranking').getBoundingClientRect().top<0)document.querySelector('.ranking').scrollIntoView({block:'start'});
 });
 const scope=val('venue')||val('area')||'全部领域';
 const info=val('field')==='abstract'?'摘要检索只影响趋势和论文列表。':$('within').checked?'仅计与检索条件同时命中的论文，分母仍是全部所选论文。':'输入检索词后可勾选“只看共现”。';
 $('rankScope').textContent='榜单范围为'+scope+'，按'+(val('field')==='title'?'题名':'题名和关键词')+'逐词去重。同一篇可属多个方向。'+info+'pp 表示百分点。';
 $('exportRank').disabled=!rankingRows.length;
}
function setRanking(value){ranking=value;rankPage=0;update()}
function drill(k=null,v='',includeOthers=false){
 const c=coverage;
 const raw=activeQuery.text,mode=activeQuery.fuzzy?'fuzzy':'exact';
 restricted=!includeOthers&&!v&&c.shared&&!val('venue')?new Set(c.vs):null;
 $('q').value=raw;$('mode').value=mode;
 $('scope').value='main';$('year').value=k===null?'':years[k];$('has').value='';$('format').value='';
 if(v)$('venue').value=v;
 switchTab('papers');update();window.scrollTo(0,0);
}
function drawTrend(){
 const q=activeQuery,c=coverage,{a,b,qty}=c,{counts,share,delta,absOnly}=stats;
 const id=q.simple,entry=INDEX.terms[id];
 $('chartType').textContent=q.any?'当前范围 · 收录概览':(val('q').trim()?'检索趋势':'趋势示例')+(id!==undefined&&id>=INDEX.known?' · 扩展词表':'');
 $('topicName').textContent=q.any?'所有论文':entry?Finder.label(id):q.text;
 $('aliases').textContent=q.any?'暂无符合榜单门槛的词，可直接输入关键词':entry?(entry[0]?Finder.english(id):'英文词条'):(q.fuzzy?'模糊搜索':'精确短语');
 if(entry){
   $('aliases').title='匹配写法　'+entry[2].join(' / ');
   if(entry[4].length>1){
     const open=btn('另 '+entry[4].length+' 种写法',()=>$('aliases').textContent=Finder.english(id),'aliasMore');
     $('aliases').replaceChildren(entry[1],open);
   }
 }else $('aliases').removeAttribute('title');
 $('toPapers').disabled=!counts.some(Boolean);
 $('toPapers').title='查看三年内符合当前范围的 '+num(counts.reduce((s,n)=>s+n,0))+' 篇论文';
 const m=$('metric');m.replaceChildren();
 const k=qty[b]?b:qty[a]?a:qty.findIndex(Boolean);
 if(k>=0){
   m.append(el('strong','',measure==='n'?num(counts[k]):pct(share[k])),el('span','unit',measure==='n'?'篇':'占比'));
   m.append(el('span','mYear',years[k]+' 年'));
   if(c.canCompare){
    const change=measure==='n'?counts[b]-counts[a]:delta;
    m.append(el('span','change'+(change<0?' down':change===0?' same':''),signed(change,measure==='n'?0:2)+(measure==='n'?' 篇':' 个百分点')));
   }
 }else m.append(el('span','caption','所选范围暂无可统计的数据'));
 press('measure',measure);
 plot(c,stats);
 const ins=$('insight');ins.replaceChildren();
 if(c.canCompare){
    const p=el('span');
    if(!counts[a]&&counts[b])p.append(a+2025+' 年未命中，'+years[b]+' 年命中 '+num(counts[b])+' 篇。');
    else if(!counts[a]&&!counts[b])p.append('对比两年均未命中。可尝试中英文别名、词首 * 或扩大范围。');
    else p.append('占比从 '+pct(share[a])+' 变为 '+pct(share[b])+'，'+(Math.abs(delta)<0.000001?'基本持平。':(delta>0?'上升 ':'下降 ')+signed(Math.abs(delta)).replace('+','')+' 个百分点。'));
    if(counts[b]>counts[a]&&delta<0)p.append('篇数增加，但增长慢于所选会议的总量。');
    if(!c.matched)p.append('各年会议范围有差异。');
    ins.append(p);
 }else ins.append('缺少可比数据。未收录的年份不作为 0 篇计算。');
 if(val('field')==='abstract'){
   const gaps=c.cohort.flat().reduce((n,g)=>n+(META.groups[g][5].gap||0),0);
   ins.append(el('div','',num(absOnly.reduce((s,n)=>s+n,0))+' 篇仅在摘要中命中。'+(gaps?'所选范围有 '+num(gaps)+' 篇待补摘要。':'')));
 }
 if(stats.omitted){
   const more=el('div','omitted');
   const subset=counts.reduce((sum,n)=>sum+n,0);
   more.append('三年内其他会议另有 '+num(stats.omitted)+' 篇。',btn('查看全部 '+num(subset+stats.omitted)+' 篇 →',()=>drill(null,'',true)));
   ins.append(more);
 }else if(!q.any&&val('field')==='abstract'&&c.shared&&qty.some((n,k)=>n<c.available[k])){
   ins.append(btn('在所选领域的全部会议检索 →',()=>drill(null,'',true)));
 }
 renderSources();
 showRelated();
}
function plot(c,d){
 const plot=$('plot'),points=$('points'),isN=measure==='n';
 plot.replaceChildren();points.replaceChildren();
 const values=(isN?d.counts:d.share).map((n,i)=>c.qty[i]?n:null);
 const svg=(tag,a,s='')=>{
   const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
   for(const [key,value] of Object.entries(a))e.setAttribute(key,value);
   e.textContent=s;return e;
 };
 plot.setAttribute('aria-hidden','true');
 const root=svg('svg',{viewBox:'0 0 540 156',preserveAspectRatio:'none'});
 const defs=svg('defs',{}),grad=svg('linearGradient',{id:'fill',x1:'0%',y1:'0%',x2:'0%',y2:'100%'});
 grad.append(svg('stop',{offset:'0%','stop-color':'#0a9b82','stop-opacity':.21}),svg('stop',{offset:'100%','stop-color':'#0a9b82','stop-opacity':.025}));
 defs.append(grad);root.append(defs);
 for(const y of [36,73,110,147])root.append(svg('path',{d:'M0 '+y+'H540',stroke:'#dde7e7','stroke-dasharray':y===147?'0':'4 5'}));
 const peak=Math.max(0.001,...values);
 const pos=values.map((v,i)=>[90+i*180,147-110*(v||0)/peak]);
 for(let i=1;i<3;i++){
   if(values[i]===null||values[i-1]===null)continue;
   const [x,y]=pos[i-1],[u,w]=pos[i];
   const line='M'+x+' '+y+' L'+u+' '+w;
   root.append(svg('path',{d:line+' L'+u+' 147 H'+x+' Z',fill:'url(#fill)'}));
   root.append(svg('path',{d:line,stroke:'#07836f','stroke-width':2.8,'stroke-linecap':'round','stroke-dasharray':i>c.b?'6 5':'0','vector-effect':'non-scaling-stroke'}));
 }
 plot.append(root);
 for(const [k,[x,y]] of pos.entries()){
   const v=values[k],available=v!==null;
   const b=btn('',()=>drill(k),'point'+(k===c.b?' focusYear':''));
   const desc=available?num(d.counts[k])+' / '+num(c.qty[k])+' 篇，'+pct(d.share[k])+'，'+c.cohort[k].length+' 个会议':'未收录';
   b.title=years[k]+' 年　'+desc;
   b.disabled=!v;
   b.setAttribute('aria-label',b.title+(v?'，查看论文':''));
   const label=el('span','dotlabel',available?(isN?num(v):pct(v)):'未收录');
   label.style.left=x/540*100+'%';
   label.style.top=(available?y:107)/156*100+'%';
   if(available){
     const mark=el('i','dot');label.append(mark);
   }else label.classList.add('absent');
   const hover=btn('',()=>drill(k),'plotHit');
   hover.disabled=b.disabled;hover.title=b.title;hover.tabIndex=-1;
   hover.style.left=k*100/3+'%';plot.append(label,hover);
   const yText=el('b','',years[k]);
   if(k===2&&available)yText.append(el('span','mini','部分'));
   b.append(yText,el('span','',available?(isN?pct(d.share[k]):num(d.counts[k])+' 篇'):'—'),el('small','',available?num(c.qty[k])+' 篇 · '+c.cohort[k].length+' 个会议':'缺少数据'));
   points.append(b);
 }
}
function renderSources(){
 const {venues,counts}=stats,{a,b}=coverage;
 const rows=venues.filter(o=>o.n.some(Boolean)),list=$('venueList');
 $('allVenues').textContent='全部会议 ('+venues.length+')';
 $('allVenues').disabled=!venues.length;
 list.replaceChildren();
 if(!rows.length)list.append(el('p','caption','当前范围内没有命中记录。'));
 for(const p of rows.slice(0,3)){
  const r=btn('',()=>drill(null,p.v),'venueRow');
  const part=counts[b]&&p.n[b]!=null?p.n[b]*100/counts[b]:null;
  const bar=el('span','barBg'),fill=el('i');fill.style.width=(part||0)+'%';bar.append(fill);
  r.append(el('b','',p.v),bar,el('span','',num(p.n[a])+' → '+num(p.n[b])+' 篇'),el('b','',pct(part)));
  r.title=years[a]+' 至 '+years[b]+' 命中篇数，以及该会议在后一年命中论文中的占比。点击查看该会议论文。';
  list.append(r);
 }
 if(rows.length&&counts[b]){
  const p=rows[0];
  if(p.n[b]*2>counts[b])list.append(el('div','caption',years[b]+' 年命中结果的 '+pct(p.n[b]*100/counts[b])+' 来自 '+p.v+'。'+(rows.length>1?'可点击会议单独查看。':'请留意单个会议的收录进度。')));
 }
}
function showSources(){
 const box=$('sourceTable'),t=el('table'),head=el('tr');
 head.append(...['会议',...years].map(v=>el('th','',v)));
 t.append(head);
 for(const {v,n,qty} of stats.venues){
  const tr=el('tr');tr.append(el('th','',v));
  for(let k=0;k<3;k++){
   const td=el('td');
   if(!qty[k])td.textContent='—';
   else{
     const b=btn(num(n[k])+' / '+num(qty[k]),()=>{$('sourceDialog').close();drill(k,v)});
     b.disabled=!n[k];td.append(b,el('small','',pct(100*n[k]/qty[k])));
   }
   tr.append(td);
  }
  t.append(tr);
 }
 box.replaceChildren(el('p','caption','各格为命中数 / 该会议当年已收录论文数。下方为会内占比。点击数字查看论文。'),t);
 $('sourceDialog').showModal();
}
function showRelated(){
 const div=$('related'),k=coverage.b;
 const items=stats.related.filter(x=>x.id<INDEX.known).slice(0,6);
 $('cooccurrence').hidden=activeQuery.any||!items.length;div.replaceChildren();
 $('coTitle').textContent=years[k]+' 共现热词';
 for(const {id,n} of items){
   const b=btn(Finder.label(id),()=>pick(id),'chip');
   b.append(el('small','',num(n)));b.title=Finder.english(id)+'，与检索词同现 '+num(n)+' 篇。点击查看该词趋势。';div.append(b);
 }
}
function passes(p){
 const tags=p[2],flags=p[3],type=val('format'),state=val('has');
 if(type==='both'?(!tags.includes('Oral')||!tags.includes('Poster')):type==='unknown'?tags.includes('Oral')||tags.includes('Poster'):type==='blank'?!!tags:type&&!tags.includes(type))return false;
 return !((state==='gap'&&!(flags&1))||(state==='ok'&&(flags&1))||(state==='orig'&&(flags&2))||(state==='auto'&&!(flags&2))||(state==='preprint'&&!(flags&4)));
}
function selectPapers(groups,q,field,extra){
 const hits=[[],[],[]],missing=[[],[]];
 page=0;groups.sort((g,h)=>META.groups[h][0]-META.groups[g][0]);
 for(const g of groups){
   for(let i=0;i<PAPERS[g].length;i++){
     if(!passes(PAPERS[g][i]))continue;
     if(extra?.[g]?.[i])hits[2].push(g*100000+i);
     else if(Finder.matches(q,g,i,field)){
       const score=q.any||field==='title'||Finder.matches(q,g,i,'title')?0:1;
       (PAPERS[g][i][3]&1?missing:hits)[score].push(g*100000+i);
     }
   }
 }
 selected=[hits[0],missing[0],hits[1],missing[1],hits[2]].flat();total=selected.length;
 const year=val('year'),v=val('venue'),scope=val('scope');
 let text='主目录按篇去重。点击题名可展开英文摘要，中文译名仅供参考。';
 if(scope==='extra')text='作者或所属机构公开说明了录用情况，尚未逐篇对照会方完整名单。这些记录不计入主目录。';
 else if(scope==='program')text='CVPR 2026 主会手册中有海报安排，当前未在 CVF 论文集与 DBLP 卷目核实出版。暂不计入主目录。';
 else if(year==='2027')text='2027 年仅有部分公开批次。ICLR 已录用论文尚未区分 Oral 和 Poster。';
 if(scope==='main'&&year&&v){
   const desc=META.chart.find(r=>r[0]===v)[3][+year-2025][2];
   if(desc!=='已收录')text=v+' '+year+'　'+desc+'。'+(year==='2027'?'后续批次可能变化。':'');
 }
 if(field==='abstract'&&!q.any)text+=' 其中 '+num(hits[2].length)+' 篇仅在英文摘要中命中。';
 const status=$('status');status.replaceChildren();
 if(restricted){
   const b=btn(val('pair')+'–'+(+val('pair')+1)+' 共同会议 '+restricted.size+' 个 ×',()=>{restricted=null;update()},'chip chosen');
   b.title='移除共同会议限制，查看所有会议';status.append(b);
 }
 status.append(text);
 $('exportPapers').disabled=!total;showPapers();
}
function paper(n){const g=Math.floor(n/100000),i=n%100000;return [g,i,PAPERS[g][i]]}
function paperCard(n){
 const [g,i,[title,kw,tags,flags,filename,url,old]]=paper(n);
 const [y,v,area,scope,dir]=META.groups[g];
 const box=el('article','box'),meta=el('div','meta'),line=el('div','rowlinks');
 const local=dir.split('/').map(encodeURIComponent).join('/')+'/'+encodeURIComponent(filename||title+'.txt');
 meta.append(el('b','conf',y+' · '+v));
 if(scope)meta.append(el('span','tag warn',scope==='program'?'日程待复核':'作者公开说明'));
 for(const t of tags?tags.split(','):['未核实展示形式'])meta.append(el('span','tag t'+t.replaceAll(' ',''),t));
 if(flags&8)meta.append(el('span','tag warn','含早期日程'));
 if(flags&1)meta.append(el('span','tag warn','待补摘要'));
 else if(flags&4)meta.append(el('span','tag','预印本来源'));
 const match=Finder.why(activeQuery,g,i,val('field'),extraMatches?.[g]?.[i]);
 if(match)meta.append(el('span','why',match));
 const expanded=el('div','expanded'),ab=el('div','abstract'),cn=el('div','translation');
 expanded.id='abstract-'+g+'-'+i;expanded.hidden=true;cn.hidden=true;
 let raw=null;
 async function load(){
   if(raw)return raw;
   if(flags&1){
     ab.textContent=scope?'暂未获取论文原文摘要。可在 TXT 中查看作者或所属机构的录用公告链接。':'暂未获取公开摘要。请查看出版方或会议的最新信息。';
     return '';
   }
   ab.textContent='正在读取本地摘要…';
   try{
     raw=(await getAbs(g))[i];
     if(!raw)throw Error();
     ab.textContent=raw;ab.dataset.loaded='1';return raw;
   }catch{
     ab.textContent='未能打开本地摘要数据，请使用“打开 TXT”查看原文。';return '';
   }
 }
 function toggle(force=false){
   expanded.hidden=force===true?false:!expanded.hidden;
   box.toggleAttribute('open',!expanded.hidden);
   for(const b of [h,expand])b.setAttribute('aria-expanded',String(!expanded.hidden));
   expand.textContent=expanded.hidden?'查看摘要':'收起摘要';
   if(!expanded.hidden)load();
 }
 const h=btn(title,toggle,'title'),expand=btn('查看摘要',toggle);
 for(const b of [expand,h]){b.setAttribute('aria-controls',expanded.id);b.setAttribute('aria-expanded','false')}
 const keywords=el('div','kw'),translated=window.ZH?.[g]?.[i],showCN=$('showChinese').checked;
 keywords.append(el('span','source',flags&2?'自动关键词':'来源关键词'));
 const pieces=kw.split('；').map(x=>x.trim()).filter(Boolean);
 const translatedKW=(window.KEY_ZH?.[g]?.[i]||'').split('；');
 for(const [k,word] of pieces.entries()){
   const id=Finder.byName(Finder.normal(word)),name=translatedKW[k]||INDEX.terms[id]?.[0];
   const b=btn(word,()=>{switchTab('trends');choosePair();if(id!=null)pick(id);else{$('q').value=word;$('mode').value='exact';update()}window.scrollTo(0,0)},'keyword');
   b.title='查看该词趋势';
   if(showCN&&name)b.append(el('span','kwcn',' '+name));
   keywords.append(b);
 }
 const trans=btn('中文翻译',async()=>{
   if(!expanded.hidden&&!cn.hidden&&cn.dataset.loaded){cn.hidden=true;trans.textContent='中文翻译';return}
   toggle(true);cn.hidden=false;
   if(cn.dataset.loaded){trans.textContent='收起译文';return}
   trans.disabled=true;trans.textContent='翻译中…';
   cn.textContent='首次加载本地翻译模型，论文内容不会上传…';
   try{
     const text=await load();
     const result=await LocalTranslate.run(title,pieces,text,translated,translatedKW);
     cn.replaceChildren(el('b','','中文机译 · 请核对原文'));
     if(result.partial)cn.append(el('small','warntext','　个别片段翻译失败，已保留原文。'));
     if(result.title)cn.append(el('div','cnHeading',result.title));
     if(result.keywords)cn.append(el('div','cnKeywords',result.keywords));
     if(result.abstract)cn.append(el('p','cnAbstract',result.abstract));
     else cn.append(el('p','','未获取到英文摘要，仅显示已取得的题名和关键词翻译。'));
     cn.dataset.loaded='1';trans.textContent='收起译文';
   }catch(err){
     console.error(err);trans.textContent='重新翻译';cn.textContent='本地翻译未完成。请使用支持 WebAssembly 的新版 Edge、Chrome 或 Firefox，并保留“研究工具”文件夹。可点击重试。';
   }finally{trans.disabled=false}
 },'linkbutton translate');
 line.append(expand,trans,link('打开 TXT',local));
 if(/^https?:\/\//i.test(url))line.append(link('论文链接 ↗',url));
 expanded.append(cn,ab);box.append(meta,h);
 if(showCN&&translated)box.append(el('div','zhTitle',translated));
 if(old)box.append(el('div','old','原题名　'+old));
 box.append(keywords,line,expanded);return box;
}
function showPapers(){
 $('total').textContent=option('scope')+'　'+num(total)+' 篇';
 const move=p=>{page=p;showPapers();$('top').scrollIntoView({block:'start'})};
 for(const id of ['topnav','bottomnav'])paging(id,page,Math.ceil(total/pageSize),move);
 const display=document.createDocumentFragment();
 if(!total)display.append(el('div','box empty','没有符合条件的记录。可修改年份、取消展示形式筛选，或切换检索范围。'));
 for(const n of selected.slice(page*pageSize,(page+1)*pageSize))display.append(paperCard(n));
 $('results').replaceChildren(display);
}
function conferenceTable(){
 const dest=$('chart');
 for(const y of years){
   const v=META.annual[y],b=btn('',()=>reset('papers',y),'yearcard');
   b.append(el('span','',y+'　'+v.editions+' 个会议'),el('b','',num(v.n)+' 篇'),el('small','',y===2027?'仅部分公开批次':'有摘要 '+num(v.a)+' 篇'));
   $('years').append(b);
 }
 for(const area of META.areas){
   const head=el('tr','sector'),td=el('th','',area);td.colSpan=5;head.append(td);dest.append(head);
   for(const [v,name,field,vals] of META.chart){
     if(field!==area)continue;
     const row=el('tr'),label=el('td');label.append(el('strong','',v),el('small','',name));row.append(label);
     for(let j=0;j<4;j++){
       const y=years[Math.min(j,2)],n=j===3?vals[2][1]:vals[j][0],cell=el('td');
       if(n){
         const b=btn(num(n),()=>{reset('papers',y,v,j===3?'extra':'main');window.scrollTo(0,0)});
         b.title=j===3?'作者公开说明':vals[j][2];b.setAttribute('aria-label',v+' '+y+' '+b.title+' '+n+' 篇');cell.append(b);
       }else cell.textContent=j===3?'':vals[j][2].includes('无对应')?'—':'待核';
       row.append(cell);
     }
     dest.append(row);
   }
 }
}
function download(name,rows){
 const safe=x=>{
   const s=String(x??'').replace(/[\r\n\t]+/g,' ');
   return typeof x==='string'&&/^\s*[=+\-@]/.test(s)?"'"+s:s;
 };
 const data=rows.map(r=>r.map(safe).join('\t')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\ufeff',data],{type:'text/tab-separated-values;charset=utf-8'}));
 const a=el('a');a.href=url;a.download='CCF-A-'+name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,55)+'.tsv';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
const fixed=n=>n===null?'':+n.toFixed(6);
function scopeTitle(){
 const c=coverage;
 return [val('area')||'全部领域',val('venue')||'全部会议',c.start+'–'+(c.start+1),c.shared?'仅共同会议':'各年可用会议'].join(' · ');
}
function exportTrend(){
 const c=coverage,q=activeQuery;
 const names=[...q.seen].map(Finder.english).join('；');
 const rows=[['输入词','识别主题','匹配方式','字段','会议范围','会议','年份','命中','已收录','占比(%)','数据说明','整理日期']];
 function line(v,n,qty){
   for(let i=0;i<3;i++)rows.push([q.text,names,q.fuzzy?'模糊':'精确短语',option('field'),scopeTitle(),v,years[i],qty[i]?n[i]:'',qty[i]||'',qty[i]?fixed(100*n[i]/qty[i]):'',qty[i]?(i===2?'仅部分批次':'已收录'):'无数据',META.date]);
 }
 line('汇总',stats.counts,c.qty);
 for(const v of stats.venues)line(v.v,v.n,v.qty);
 download('趋势-'+(q.text||'全部论文'),rows);
}
function exportRank(){
 const c=coverage,name=$('rankingTabs').querySelector('[aria-pressed=true]').textContent;
 const rows=[['排名','方向','英文','口径','范围','类别','词表','上年最多','当年至少',c.start+'篇数',(c.start+1)+'篇数',c.start+'总量',(c.start+1)+'总量','占比变化(百分点)','整理日期','说明']];
 rankingRows.forEach(({id,before,now,delta},i)=>{
   const [cn,en]=INDEX.terms[id];
   rows.push([i+1,cn,en,val('field')==='title'?'题名':'题名和关键词',scopeTitle()+($('within').checked?' · 共现于 '+activeQuery.text:''),name,option('dictionary'),ranking==='new'?integer('maxBefore'):'',ranking==='freq'?'':integer('minNow'),before,now,c.qty[c.a]||'',c.qty[c.b],fixed(delta),META.date,c.b===2?'2027仅部分批次':'']);
 });
 download(name+'-'+c.start+'-'+(c.start+1),rows);
}
function exportPapers(){
 const rows=[['年份','会议','题名','中文译名','关键词','关键词来源','展示形式','摘要状态','来源链接','TXT 相对路径','收录范围','检索词','关键词参考译文','匹配方式','检索字段','命中位置']];
 for(const n of selected){
   const [g,i,[t,k,tags,f,file,url]]=paper(n);
   const [y,v,,,path]=META.groups[g];
   const zh=window.KEY_ZH?.[g]?.[i]?.split('；')||[];
   const keys=k.split('；').map((s,j)=>zh[j]||s).join('；');
   rows.push([y,v,t,window.ZH?.[g]?.[i],k,f&2?'自动提取':'来源提供',tags,f&1?'待补':'有摘要',url,path+'/'+(file||t+'.txt'),option('scope'),activeQuery.text,keys,option('mode'),option('field'),Finder.why(activeQuery,g,i,val('field'),extraMatches?.[g]?.[i])]);
 }
 download('论文-'+(activeQuery.text||option('scope')),rows);
}
function start(){
 const n=Object.values(META.annual).reduce((s,r)=>s+r.n,0);
 $('intro').textContent=num(n)+' 篇主目录论文　·　'+META.chart.length+' 个 A 类会议　·　'+META.areas.length+' 个领域';
 $('stamp').textContent='2025 – 2027　 /　 更新至 '+META.date;
 $('wordHelp').textContent='精选词表有 '+num(INDEX.known)+' 组中英术语。全部词表有 '+num(INDEX.terms.length)+' 组，包含从论文关键词中提取的扩展词，部分中文为机译。榜单随领域、会议和对比年份更新，按题名和关键词或仅题名计数。勾选“只看共现”后，榜单也会按检索词筛选。英文摘要仅用于趋势和论文检索。不同主题可能有交集。';
 for(const area of META.areas)$('area').append(new Option(area,area));
 conferenceTable();areaOptions();
 $('tools').onsubmit=e=>{e.preventDefault();hideSuggest();update()};
 $('tools').onchange=e=>{
   const id=e.target.id;
   if(id==='q')return;
   hideSuggest();rankPage=0;
   if(id==='area')areaOptions();
   if(['area','venue','scope'].includes(id))restricted=null;
   if(id==='area'||id==='venue')choosePair();
   update();
 };
 $('q').onkeydown=navigate;
 $('q').onblur=()=>setTimeout(()=>{if(document.activeElement!==$('q'))hideSuggest()},100);
 $('q').oninput=e=>{
   if(e.isComposing)return;
   clearTimeout(delay);suggestions();if($('within').checked)rankPage=0;
   if(val('field')!=='abstract'||!val('q').trim())delay=setTimeout(update,290);
   else{++epoch;$('busy').hidden=false;$('busy').textContent='按回车或点击检索按钮，搜索本地英文摘要。';document.body.classList.add('pending')}
 };
 $('q').oncompositionend=()=>$('q').oninput({});
 $('clear').onclick=()=>reset();
 for(const next of Object.keys(sectionTitle))$(next+'Tab').onclick=()=>{
   if(next===tab)return;
   if(next==='papers'&&tab==='trends'&&activeQuery&&val('q').trim()===activeQuery.text&&val('q').trim())return drill();
   switchTab(next);update();
 };
 for(const b of $('rankingTabs').children)b.onclick=()=>setRanking(b.value);
 for(const b of $('measure').children)b.onclick=()=>{measure=b.value;drawTrend()};
 for(const id of ['maxBefore','minNow','dictionary','within'])$(id).onchange=()=>{
   if($(id).type==='number')$(id).value=integer(id);
   rankPage=0;update();
 };
 for(const id of ['maxBefore','minNow'])$(id).onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
 $('help').onclick=()=>$('guide').showModal();
 document.querySelectorAll('.dismiss').forEach(b=>b.onclick=()=>b.closest('dialog').close());
 $('toPapers').onclick=()=>drill();
 $('showChinese').onchange=showPapers;
 $('allVenues').onclick=showSources;
 $('exportTrend').onclick=exportTrend;$('exportRank').onclick=exportRank;$('exportPapers').onclick=exportPapers;
 update();
}
if(window.META&&window.PAPERS&&window.INDEX&&META.groups.length===PAPERS.length&&INDEX.tags.length===PAPERS.length)start();
else $('intro').textContent='本地索引未加载。请完整解压，保留“检索数据”和“研究工具”文件夹。';
