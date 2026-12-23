// Protect computer science terminology when translating English into Chinese.
function translatorWithTerms(translate, glossary) {
  const dict=new Map();
  const skip=new Set(('ai privacy robotic optimization classification recommendation sampling retrieval dataset datasets processor processors caching cache caches compiler compilers planning exploration visualization evaluation prediction personalization compression clustering quantization blockchain '+
    'activity game games developer developers memory memories security storage reaction task algorithm role example prompt prompts trust sleep user users education performance tokens coding programming model type types children formula formulas sequence sequences text phase class light estimation target processor interview verification switch language speed application audio file connection context question response constraint capacity study reflection mobile avatar activation ethics latency localization program convergence importance').split(' '));
  for(const [name,,aliases] of glossary) {
    for(const alias of aliases) {
      if(!skip.has(alias)&&!/[+#]/.test(alias))dict.set(alias,name);
    }
  }
  for(const [k,v] of Object.entries({federated:'联邦式',tokens:'词元',token:'词元',unlearning:'遗忘学习',pretrained:'预训练',asymptotic:'渐近',llama:'Llama',multiview:'多视图','token level':'词元级',ml:'机器学习','global local':'全局与局部','sparse mixture of experts':'稀疏混合专家模型','real world':'真实世界','neural network based':'基于神经网络',sparse:'稀疏',supervision:'监督',monocular:'单目',unsupervised:'无监督',reward:'奖励',rewards:'奖励'}))dict.set(k,v);
  for(const [k,v] of Object.entries({
    'on policy':'同策略','off policy':'离策略','policy contraction':'策略收缩','policy learning':'策略学习',
    'policy evaluation':'策略评估','policy update':'策略更新','policy updates':'策略更新',
    'degradation classification':'退化分类','multi agent coordination':'多智能体协调',
    'coreset':'核心集','coresets':'核心集','fine grained':'细粒度','distribution shift':'分布偏移',
    'self supervised':'自监督','zero shot':'零样本','few shot':'少样本','masked':'掩码',
    'self attention':'自注意力','hallucinations':'幻觉','positional encoding':'位置编码',
    'autoregressive':'自回归','auto regressive':'自回归','autoregression':'自回归',
    'non autoregressive':'非自回归','nonautoregressive':'非自回归','semi autoregressive':'半自回归',
    'autoregressive generation':'自回归生成','autoregressive modeling':'自回归建模',
    'retriever':'检索器','retrievers':'检索器','reranker':'重排序器','rerankers':'重排序器',
    'cross modal':'跨模态','multi granularity':'多粒度','in memory computing':'存内计算',
    'memory bandwidth':'内存带宽','memory access':'内存访问',
    'sample efficient':'样本高效','sample efficiency':'样本效率',
    'test time compute':'测试时计算','visual grounding':'视觉定位','semantic grounding':'语义定位'
  }))dict.set(k,v);
  const acronyms=new Map();
  for(const [cn,en,_,other,abbr] of glossary){
    const short=[en,...abbr].find(v=>/^[A-Z][A-Z\d]{1,7}$/.test(v));
    if(short)acronyms.set(cn,short);
  }
  const words=[...dict.keys()].sort((a,b)=>b.length-a.length).map(x=>x.replace(/ /g,'[\\s_‐‑–—-]+'));
  const special=/\bZX\d+\b/i;
  const formula=/\${1,2}[^$\n]{1,230}\${1,2}|\\\([^\n]{1,230}?\\\)|\\\[[^\n]{1,230}?\\\]/;
  const re=new RegExp(formula.source+'|\\b(?:'+words.join('|')+')\\b','gi');
  const clean=s=>s.trim().replace(/([\u3400-\u9fff]{2,19})\s*[（(]\s*\1\s*[）)]/g,(_,t)=>acronyms.has(t)?t+'（'+acronyms.get(t)+'）':t)
    .replace(/([，、。！？；：])\s+/g,'$1')
    .replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g,'$1')
    .replace(/([\u3400-\u9fff])\s*([,?:;!])\s*/g,(_,a,x)=>a+'，？：；！'[',?:;!'.indexOf(x)])
    .replace(/图(?:形|谱|表)神经网络/g,'图神经网络').replace(/大型语言模型/g,'大语言模型')
    .replace(/可差异化编程/g,'可微编程').replace(/强化学习学习/g,'强化学习').replace(/自我监督/g,'自监督')
    .replace(/([一-鿿]{2,9})\1{2,}/g,'$1')
    .replace(/多(?:剂|代理|智能体型)(?=强化学习|系统|协作|学习)/g,'多智能体')
    .replace(/高效高效/g,'有效且高效').replace(/培训(?=数据|样本|集|模型|过程|方法|效率|阶段|策略|时间|算法|成本|框架)/g,'训练')
    .replace(/(?<=模型|预|再|联合|额外|多模态|分布式)培训/g,'训练');
  function prepare(s){
    const terms=[];
    if(special.test(s))return [s,terms];
    const masked=s.replace(re,word=>{
      const k=word.toLowerCase().replace(/[\s_‐‑–—-]+/g,' ');
      const value=formula.test(word)?word:dict.get(k);
      if(!value)return word;
      let n=terms.indexOf(value);
      if(n<0)n=terms.push(value)-1;
      return 'ZX'+(n+1);
    });
    return [masked,terms];
  }
  return function(strings){
    const input=strings.map(prepare),res=translate(input.map(a=>a[0]));
    const failed=[];
    for(let i=0;i<res.length;i++) {
      const terms=input[i][1];
      if(!terms.length)continue;
      const seen=new Set();
      const result=res[i].replace(/ZX\s*[-_ ]?(\d{1,2})/gi,(x,n)=>{
        if(!terms[n-1])return x;
        seen.add(+n);
        return terms[n-1];
      });
      if(seen.size!==terms.length||special.test(result))failed.push(i);
      else res[i]=result;
    }
    if(failed.length) {
      const repair=translate(failed.map(i=>strings[i]));
      failed.forEach((n,i)=>res[n]=repair[i]);
    }
    return res.map(clean);
  };
}
if(typeof exports!=='undefined')module.exports=translatorWithTerms;
