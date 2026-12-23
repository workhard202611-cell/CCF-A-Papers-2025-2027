'use strict';
// Classic scripts work on file:// as well as HTTP. The model is loaded only
// when requested, and the CPU-intensive work stays off the UI thread.
const LocalTranslate=(()=>{
  let worker,ready,serial=0,timer;
  const tasks=new Map();
  function load(src){
    return new Promise((ok,no)=>{
      const tag=document.createElement('script');
      tag.src='研究工具/'+src+'.js';
      tag.onload=()=>{tag.remove();ok()};
      tag.onerror=()=>{tag.remove();no(Error('本地翻译文件不可用 '+src))};
      document.head.append(tag);
    });
  }
  function close(err){
    clearTimeout(timer);
    if(worker)worker.terminate();
    worker=ready=null;
    for(const {reject} of tasks.values())reject(err);
    tasks.clear();
  }
  function idle(){
    clearTimeout(timer);
    if(!tasks.size)timer=setTimeout(()=>close(),120000);
  }
  function handleInsideWorker(){
    const files=[];
    let translate,core;
    const fail=e=>self.postMessage({error:String(e)});
    self.onmessage=e=>{
      const {kind,part,at,total,base64,glossary,id,strings}=e.data;
      try{
        if(kind==='bytes'){
          if(!at)files[part]=new Uint8Array(total);
          if(Uint8Array.fromBase64)files[part].set(Uint8Array.fromBase64(base64),at);
          else{
            const text=atob(base64);
            for(let i=0;i<text.length;i++)files[part][at+i]=text.charCodeAt(i);
          }
        }else if(kind==='start'){
          core=glossary;
          self.Module={
            wasmBinary:files.pop(),instantiateWasm,onAbort:fail,
            onRuntimeInitialized(){
              try {
                translate=translatorWithTerms(makeEngine(self.Module,files),core);
                files.length=0;
                self.postMessage({id:0});
              }catch(err){fail(err)}
            }
          };
          runBergamot();
        }else if(kind==='translate'){
          const results=translate(strings);
          self.postMessage({id,results});
        }
      }catch(err){fail(err)}
    };
  }
  async function start(){
    if(!window.BERGAMOT)await load('翻译/runtime');
    if(!window.makeEngine)await load('engine');
    if(!window.translatorWithTerms)await load('terms');
    const source=[makeEngine,instantiateWasm,translatorWithTerms,handleInsideWorker].map(f=>f.toString()+'\n').join('')+
      'function runBergamot(){var Module=self.Module;\n'+BERGAMOT.source+'\n}\nhandleInsideWorker();';
    const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
    try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
    worker.onmessage=({data})=>{
      if(data.error){close(Error(data.error));return}
      const t=tasks.get(data.id);
      if(t){tasks.delete(data.id);t.resolve(data.results)}
      idle();
    };
    worker.onerror=e=>close(Error(e.message||'翻译线程未启动'));
    try{
      window.acceptBergamotChunk=(part,at,total,base64)=>worker.postMessage({kind:'bytes',part,at,total,base64});
      for(let i=0;i<BERGAMOT.chunks;i++)await load('翻译/part'+i);
    }finally{delete window.acceptBergamotChunk}
    if(!worker)throw Error('翻译模型加载失败');
    const built=new Promise((resolve,reject)=>{
      tasks.set(0,{resolve,reject});
      worker.postMessage({kind:'start',glossary:INDEX.terms.slice(0,INDEX.known)});
    });
    return built;
  }
  async function request(strings) {
    clearTimeout(timer);
    if(!ready)ready=start().catch(e=>{close(e);throw e});
    await ready;clearTimeout(timer);
    const id=++serial;
    return new Promise((resolve,reject)=>{
      tasks.set(id,{resolve,reject});
      worker.postMessage({kind:'translate',id,strings});
    });
  }
  async function run(title,keywords,abstract,translated,labels=[]) {
    const inputs=[];
    const add=x=>inputs.push(x)-1;
    const t=translated?null:add(title);
    const keys=keywords.map((w,i)=>{
      const id=Finder.byName(Finder.normal(w));
      const label=labels[i]||INDEX.terms[id]?.[0];
      if(!label&&/^[A-Z0-9.+_-]{1,20}$/.test(w))return w;
      return label||add(w);
    });
    const parts=abstract?abstract.trim().split(/(?<=[.?!])\s+(?=[A-Z0-9(\[])/).filter(Boolean).map(add):[];
    const out=inputs.length?await request(inputs):[];
    const cognitive=/\b(?:agent(?:ic)? memor(?:y|ies)|memor(?:y|ies) for (?:llm )?agents)\b/i.test([title,...keywords].join(' '));
    const rl=/reinforcement learning|policy (?:learning|contraction|optimization|gradient)|\bRLHF\b|\bPPO\b/i.test(title+' '+abstract);
    const adapt=s=>{
      if(rl)s=s.replace(/政策/g,'策略');
      if(cognitive)s=s.replace(/(?:内存|存储器)(?=表征|组织|表示|系统|检索|管理|模块|机制|文件|更新|模型|条目|库|。|，|的|与|$)/g,'记忆');
      return s;
    };
    let partial=false;
    for(let i=0;i<out.length;i++){
      if(!out[i]||out[i].includes('\ufffd')||(/\bZX\d+\b/i.test(out[i])&&!/\bZX\d+\b/i.test(inputs[i]))){
        out[i]=inputs[i];partial=true;
      }
    }
    return {
      title:translated||adapt(out[t]),partial,
      keywords:keys.map(k=>adapt(typeof k==='string'?k:out[k])).join(' · '),
      abstract:parts.map(i=>adapt(out[i])).join('')
    };
  }
  return {run};
})();
