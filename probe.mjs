import {execSync} from 'child_process'; import fs from 'fs';
const K=process.env.KEY.trim(),V='KylrHp6ZWnFm3rme6tlU',H={'xi-api-key':K},B='https://api.elevenlabs.io/v1/',out=x=>console.log('OUT '+x);
const L={ar:['ar','[laughs] ','والله ضحكتني، تعال الديوانية الليلة ونسولف على راحتنا.'],
 'ar-sigh':['ar','[sighs] ','تدري، اليوم كان طويل عليّ شوي.'],
 ru:['ru','','Слушай, я весь день думал о море. Приезжай в Кувейт, посидим, попьём чаю и поговорим по душам.'],
 fr:[null,'','Écoute, j’ai pensé à la mer toute la journée. Viens au Koweït, on boira un thé et on discutera tranquillement.'],
 ka:['ka','','იცი, მთელი დღე ზღვაზე ვფიქრობდი. ჩამოდი ქუვეითში, ჩაი დავლიოთ და მშვიდად ვილაპარაკოთ.'],
 en:[null,'[chuckles] ','Honestly, you should come sit with us one night. Bring nothing, just come hungry.']};
for(const [n,[lc,cue,t]] of Object.entries(L)){
 const s=Date.now();const r=await fetch(B+`text-to-speech/${V}/stream/with-timestamps?output_format=mp3_44100_64`,{method:'POST',headers:{...H,'content-type':'application/json'},body:JSON.stringify({text:cue+t,model_id:'eleven_v4_turbo',voice_settings:{stability:.42,similarity_boost:.75},...(lc&&{language_code:lc})})});
 if(!r.ok){out(n+' '+r.status+' '+(await r.text()).slice(0,200));continue}
 let line='',first,parts=[],ch=[],tm=[],firsts=[];const d=new TextDecoder();
 for await(const c of r.body){first??=Date.now()-s;line+=d.decode(c,{stream:true});const ls=line.split('\n');line=ls.pop();for(const l of ls)if(l.trim()){const j=JSON.parse(l);if(j.audio_base64)parts.push(Buffer.from(j.audio_base64,'base64'));if(j.alignment){firsts.push(j.alignment.character_start_times_seconds[0]);ch.push(...j.alignment.characters);tm.push(...j.alignment.character_start_times_seconds)}}}
 const b=Buffer.concat(parts);let i=1,mono=true;for(;i<tm.length;i++)if(tm[i]<tm[i-1])mono=false;
 fs.writeFileSync('x.mp3',b);const f=new FormData();f.set('model_id','scribe_v2');f.set('language_code',n.slice(0,2));f.set('file',new Blob([b]),'x.wav');const h=await(await fetch(B+'speech-to-text',{method:'POST',headers:H,body:f})).json();
 out(`${n} type=${r.headers.get('content-type')} first=${first} all=${Date.now()-s} parts=${parts.length} chunkstarts=${firsts.slice(0,6)} mono=${mono} exact=${ch.join('')===cue+t} lead=${tm[cue.length]} last=${tm.at(-1)} kb=${b.length>>10} heard=${h.text}`);
 console.log('FILE '+n+' '+b.toString('base64'));
}
for(const [l,o] of [['ru',['ar','en']],['ka',['ar','en']],['ar',['en']]]) for (const form of ['repeat','comma']) {
 const {token}=await(await fetch(B+'single-use-token/realtime_scribe',{method:'POST',headers:H})).json();
 const q=new URLSearchParams({model_id:'scribe_v2_realtime',audio_format:'pcm_16000',commit_strategy:'manual',language_code:l,token});
 if(form==='repeat')o.forEach(x=>q.append('secondary_languages',x));else q.append('secondary_languages',o.join(','));
 const pcm=(()=>{return null})();
 await new Promise(done=>{const w=new WebSocket('wss://api.elevenlabs.io/v1/speech-to-text/realtime?'+q);const e=setTimeout(()=>{w.close();done()},8000);
  w.onmessage=m=>{const j=JSON.parse(m.data);out(`ws ${l} ${form} ${JSON.stringify(j).slice(0,500)}`);if(/started|error/.test(j.message_type)){clearTimeout(e);w.close();done()}};w.onclose=e2=>{out(`closed ${e2.code} ${e2.reason}`);done()}});
}
