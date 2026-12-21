// 云函数 voice：腾讯云语音识别（一句话）+ 语音合成（通用）
// 密钥从环境变量 TENCENT_SECRET_ID / TENCENT_SECRET_KEY 读取，不进前端。
// 免费额度：识别每月5000次；合成大模型音色10万字符、基础/精品音色800万字符（领免费包、不开后付费）。
// TextToVoice 单次中文上限150字，长回复按句切成≤140字逐段合成，前端顺序播放；
// 大模型音色失败（如免费包用完）自动降级精品音色101001，不中断播报。
const https = require('https');
const crypto = require('crypto');

function sha256(s){return crypto.createHash('sha256').update(s).digest('hex');}
function hmac(key,s){return crypto.createHmac('sha256',key).update(s).digest();}

function callTencent(service, action, version, payload){
  return new Promise((resolve,reject)=>{
    const secretId=process.env.TENCENT_SECRET_ID, secretKey=process.env.TENCENT_SECRET_KEY;
    if(!secretId||!secretKey) return resolve({ok:false,error:'语音服务未配置'});
    const host=service+'.tencentcloudapi.com';
    const body=JSON.stringify(payload);
    const ts=Math.floor(Date.now()/1000);
    const date=new Date(ts*1000).toISOString().slice(0,10);
    const canonicalHeaders='content-type:application/json; charset=utf-8\nhost:'+host+'\n';
    const signedHeaders='content-type;host';
    const canonicalRequest='POST\n/\n\n'+canonicalHeaders+'\n'+signedHeaders+'\n'+sha256(body);
    const scope=date+'/'+service+'/tc3_request';
    const stringToSign='TC3-HMAC-SHA256\n'+ts+'\n'+scope+'\n'+sha256(canonicalRequest);
    const kDate=hmac('TC3'+secretKey,date);
    const kService=hmac(kDate,service);
    const kSigning=hmac(kService,'tc3_request');
    const signature=crypto.createHmac('sha256',kSigning).update(stringToSign).digest('hex');
    const authorization='TC3-HMAC-SHA256 Credential='+secretId+'/'+scope+', SignedHeaders='+signedHeaders+', Signature='+signature;
    const req=https.request({hostname:host,path:'/',method:'POST',timeout:55000,headers:{
      'Content-Type':'application/json; charset=utf-8','Host':host,'Authorization':authorization,
      'X-TC-Action':action,'X-TC-Version':version,'X-TC-Timestamp':String(ts),'X-TC-Region':'ap-guangzhou'
    }},res=>{let buf='';res.on('data',c=>buf+=c);res.on('end',()=>{
      try{const j=JSON.parse(buf);const r=j.Response||{};
        if(r.Error) resolve({ok:false,error:r.Error.Code+': '+r.Error.Message});
        else resolve({ok:true,data:r});
      }catch(e){resolve({ok:false,error:'语音接口返回异常'});}
    });});
    req.on('timeout',()=>req.destroy(new Error('请求超时')));
    req.on('error',e=>resolve({ok:false,error:e.message}));
    req.write(body);req.end();
  });
}

function synth(text,voiceType){
  return callTencent('tts','TextToVoice','2019-08-23',{
    Text:text,SessionId:'jiejiu-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),
    ModelType:1,VoiceType:voiceType,Codec:'mp3',SampleRate:16000
  });
}
function splitText(text,max){
  const parts=text.match(/[^。！？!?；;\n]+[。！？!?；;]?/g)||[text];
  const chunks=[];let cur='';
  for(let p of parts){
    while(p.length>max){ if(cur){chunks.push(cur);cur='';} chunks.push(p.slice(0,max)); p=p.slice(max); }
    if((cur+p).length>max){ chunks.push(cur); cur=p; } else cur+=p;
  }
  if(cur) chunks.push(cur);
  return chunks.filter(Boolean);
}

exports.main=async(event)=>{
  if(event.action==='asr'){
    if(!event.audio || typeof event.audio!=='string') return {ok:false,error:'没有录音数据'};
    if(event.audio.length>1800000) return {ok:false,error:'录音太长，请缩短后再试'};
    let dataLen=0;
    try{ dataLen=Buffer.from(event.audio,'base64').length; }catch(e){ return {ok:false,error:'录音数据无效'}; }
    if(!dataLen) return {ok:false,error:'录音数据无效'};
    const r=await callTencent('asr','SentenceRecognition','2019-06-14',{
      EngSerViceType:'16k_zh',SourceType:1,VoiceFormat:'mp3',Data:event.audio,DataLen:dataLen
    });
    if(!r.ok) return r;
    return {ok:true,text:(r.data.Result||'').trim()};
  }
  if(event.action==='tts'){
    const text=String(event.text||'').replace(/\s+/g,' ').trim().slice(0,900);
    if(!text) return {ok:false,error:'没有文本'};
    const chunks=splitText(text,140);
    const audios=[];
    for(const chunk of chunks){
      let r=await synth(chunk,501001);
      if(!r.ok) r=await synth(chunk,101001);
      if(!r.ok) return audios.length?{ok:true,audios,audio:audios[0]}:r;
      audios.push(r.data.Audio);
    }
    return {ok:true,audios,audio:audios[0]};
  }
  return {ok:false,error:'未知动作'};
};
