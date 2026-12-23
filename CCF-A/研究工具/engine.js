function makeEngine(Module, files) {
  const [modelMem, shortlistMem, src, trg] = [256,64,64,64].map((n,i)=>{
    const mem=new Module.AlignedMemory(files[i].byteLength,n);
    mem.getByteArrayView().set(files[i]);
    return mem;
  });
  const vocabs=new Module.AlignedMemoryList();
  vocabs.push_back(src); vocabs.push_back(trg);
  const service=new Module.BlockingService({cacheSize:0});
  const config=[
    'beam-size: 1','normalize: 1.0','word-penalty: 0','alignment: soft',
    'max-length-break: 128','mini-batch-words: 512','workspace: 64',
    'max-length-factor: 2.2','skip-cost: true','gemm-precision: int8shiftAlphaAll'
  ].join('\n');
  const model=new Module.TranslationModel(config,modelMem,shortlistMem,vocabs,null);
  return function translate(strings,html=false) {
    const opts=new Module.VectorResponseOptions(), inputs=new Module.VectorString();
    let output;
    try {
      for(const s of strings) {
        inputs.push_back(s);
        opts.push_back({qualityScores:false,alignment:false,html});
      }
      output=service.translate(model,inputs,opts);
      return strings.map((_,i)=>{
        const row=output.get(i);
        try {return row.getTranslatedText()}finally {row.delete()}
      });
    } finally {
      if(output)output.delete();
      inputs.delete();opts.delete();
    }
  };
}
function instantiateWasm(info,accept) {
  const functions=['int8_prepare_a','int8_prepare_b','int8_prepare_b_from_transposed','int8_prepare_b_from_quantized_transposed','int8_prepare_bias','int8_multiply_and_add_bias','int8_select_columns_of_b'];
  info.wasm_gemm=Object.fromEntries(functions.map(name=>{
    const fallback=name.replace(/_(.)/g,(_,c)=>c.toUpperCase())+'Fallback';
    return [name,(...args)=>Module.asm[fallback](...args)];
  }));
  WebAssembly.instantiate(Module.wasmBinary,info).then(r=>accept(r.instance)).catch(Module.onAbort);
  return {};
}
if(typeof exports!=='undefined')module.exports={makeEngine,instantiateWasm};
