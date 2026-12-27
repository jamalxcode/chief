import os,requests,librosa,base64,numpy as np,torch,subprocess,time,json
class L(list):
    def append(self,x): super().append(x); print('OUT '+x.replace('\n',' '),flush=True)
K=os.environ['KEY'].strip();V=os.environ['VOICE'];H={'xi-api-key':K};out=L()
B='https://api.elevenlabs.io/v1/'
prev=None
for u in (f'shared-voices?search={V}',f'shared-voices?search=Abu%20Saqr','shared-voices?language=ar&page_size=100',f'voices/{V}/settings'):
    r=requests.get(B+u,headers=H,timeout=30)
    if not r.ok: out.append(f'{u[:40]} {r.status_code} {r.text[:160]}');continue
    j=r.json()
    if 'voices' not in j: out.append(f'{u} {json.dumps(j)[:300]}');continue
    m=[v for v in j['voices'] if v['voice_id']==V or 'saqr' in v['name'].lower()]
    out.append(f"{u[:40]}: {len(j['voices'])} found, match {json.dumps([{k:v.get(k) for k in ('voice_id','name','accent','gender','age','category','language','locale','description','preview_url','verified_languages')} for v in m],ensure_ascii=False)[:900]}")
    for v in m:
        if v['voice_id']==V and v.get('preview_url'): prev=v['preview_url']
    if prev: break
from speechbrain.inference.speaker import EncoderClassifier
E=EncoderClassifier.from_hparams('speechbrain/spkrec-ecapa-voxceleb',savedir='ecapa')
def emb(f):
    y,_=librosa.load(f,sr=16000);y,_=librosa.effects.trim(y,top_db=35)
    f0,_,_=librosa.pyin(y,fmin=60,fmax=400,sr=16000)
    e=E.encode_batch(torch.tensor(y)[None]).squeeze().numpy();return e/np.linalg.norm(e),np.nanmedian(f0),np.nanstd(f0),len(y)/16000
ref=None
if prev:
    open('preview.mp3','wb').write(requests.get(prev,timeout=30).content);ref=emb('preview.mp3');out.append(f'preview {ref[3]:.1f}s pitch {ref[1]:.0f}±{ref[2]:.0f}')
    print('FILE preview '+base64.b64encode(open('preview.mp3','rb').read()).decode())
    r=requests.post(B+'speech-to-text',headers=H,data={'model_id':'scribe_v2','language_code':'ar','timestamps_granularity':'none'},files={'file':open('preview.mp3','rb')});ptext=r.json().get('text','');out.append('preview says: '+ptext)
T='هلا والله، شلونك اليوم؟ وايد مشتاقين لك. قول لي شنو سويت، وشنو ناوي تسوي الليلة في السالمية؟'
C={k+t:dict(m=m,s=st,l=l) for k,m in (('v4turbo','eleven_v4_turbo'),('v4','eleven_v4'),('v3conv','eleven_v3_conversational')) for t,st,l in (('',None,'ar'),('-nolang',None,None),('-loose',{'stability':.3,'similarity_boost':.75},'ar'))}
for n,c in C.items():
    es=[]
    for k,text in enumerate([T]+([ptext[:220]] if prev and ptext else [])):
        b={'text':text,'model_id':c['m']}
        if c.get('l','ar'): b['language_code']='ar'
        if c['s']: b['voice_settings']=c['s']
        t=time.time();r=requests.post(f'{B}text-to-speech/{V}/stream?output_format=mp3_44100_128',headers=H,json=b,stream=True,timeout=60);first=None;d=b''
        for ch in r.iter_content(4096):
            first=first or time.time()-t;d+=ch
        if not r.ok: out.append(f'{n} {r.status_code} {d[:200]}');break
        open('x.mp3','wb').write(d);x=emb('x.mp3');es.append((x,first,time.time()-t))
        print(f'FILE {n}{k} '+base64.b64encode(d).decode())
    if es: out.append(f"{n}: "+' | '.join((f"like preview {float(ref[0]@x[0]):.3f} " if ref else '')+f"pitch {x[1]:.0f}±{x[2]:.0f} {x[3]:.1f}s first {a:.2f}s all {z:.2f}s" for x,a,z in es))
W={'ru':'Привет! Рад тебя видеть. Ну рассказывай, как прошёл день и что будем делать вечером?','fr':"Salut, ça fait plaisir de te voir ! Alors, raconte, comment s'est passée ta journée ?",'ka':'გამარჯობა, მიხარია შენი ნახვა! აბა მითხარი, როგორ ჩაიარა დღემ და რას ვაკეთებთ საღამოს?','en':"Hey, good to see you. So tell me, how was your day, and what are we going to do tonight?"}
for l,text in W.items():
    for m in ('eleven_v4_turbo','eleven_v3_conversational'):
        b={'text':text,'model_id':m}
        if m!='eleven_multilingual_v2': b['language_code']=l
        t=time.time();r=requests.post(f'{B}text-to-speech/{V}/stream?output_format=mp3_44100_128',headers=H,json=b,timeout=60)
        if not r.ok: out.append(f'{l} {m} {r.status_code} {r.text[:140]}');continue
        z=time.time()-t;open('x.mp3','wb').write(r.content);x=emb('x.mp3');print(f'FILE {l}_{m} '+base64.b64encode(r.content).decode())
        q=requests.post(B+'speech-to-text',headers=H,data={'model_id':'scribe_v2','language_code':l,'timestamps_granularity':'none'},files={'file':open('x.mp3','rb')}).json().get('text')
        out.append(f"{l} {m}: "+(f"like preview {float(ref[0]@x[0]):.3f} " if ref else '')+f"pitch {x[1]:.0f}±{x[2]:.0f} {x[3]:.1f}s all {z:.2f}s heard: {q}")

for m in ('eleven_v4_turbo','eleven_v3_conversational'):
    for n,b in {'prev':{'text':'والله زين.','previous_text':'هلا.'},'speed':{'text':T,'voice_settings':{'stability':.4,'similarity_boost':.75,'speed':.9}},'laugh':{'text':'[laughs] لا والله! عاد هذي ما تنبلع.'},'sigh':{'text':'[sighs] الله يعينك يا خوي.'},'mix':{'text':'خلصت الـ meeting وبروح الديوانية.'}}.items():
        t=time.time();r=requests.post(f'{B}text-to-speech/{V}/stream/with-timestamps?output_format=mp3_44100_64',headers=H,json={'model_id':m,'language_code':'ar',**b},stream=True,timeout=60)
        if not r.ok: out.append(f'{m} {n} {r.status_code} {r.text[:200]}');continue
        d=b'';a=[];first=None
        for line in r.iter_lines():
            if not line: continue
            first=first or time.time()-t;j=json.loads(line);d+=base64.b64decode(j.get('audio_base64') or '');q=j.get('alignment')
            if q and q['characters']: a.append(f"{''.join(q['characters'])[:14]}@{q['character_start_times_seconds'][0]:.2f}-{q['character_end_times_seconds'][-1]:.2f}")
        open('x.mp3','wb').write(d);x=emb('x.mp3');print(f'FILE {m}_{n} '+base64.b64encode(d).decode())
        w=requests.post(B+'speech-to-text',headers=H,data={'model_id':'scribe_v2','language_code':'ar','tag_audio_events':'true'},files={'file':open('x.mp3','rb')}).json().get('text')
        out.append(f"{m} {n}: first {first:.2f} all {time.time()-t:.2f} {x[3]:.1f}s pitch {x[1]:.0f} align {a[:5]} heard {w}")
for s in range(0,len(out),9): print('::notice::'+'%0A'.join(o.replace('\n',' ') for o in out[s:s+9]))
