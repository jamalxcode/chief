import os,requests,librosa,base64,numpy as np,torch,subprocess,time,json
K=os.environ['KEY'].strip();V=os.environ['VOICE'];H={'xi-api-key':K};out=[]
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
C={'now':dict(m='eleven_flash_v2_5',s={'stability':.42,'similarity_boost':.75,'speed':1.02}),
'flash-default':dict(m='eleven_flash_v2_5',s=None),'flash-nolang':dict(m='eleven_flash_v2_5',s=None,l=None),
'flash-sim1':dict(m='eleven_flash_v2_5',s={'stability':.5,'similarity_boost':1,'speed':1}),
'turbo':dict(m='eleven_turbo_v2_5',s=None),
'multi-default':dict(m='eleven_multilingual_v2',s=None,l=None),'multi-sim1':dict(m='eleven_multilingual_v2',s={'stability':.5,'similarity_boost':1,'use_speaker_boost':True},l=None),
'v3-default':dict(m='eleven_v3',s=None,l='ar'),'v3-nolang':dict(m='eleven_v3',s=None,l=None),'v3-stable':dict(m='eleven_v3',s={'stability':1.0},l='ar'),'v3-creative':dict(m='eleven_v3',s={'stability':0.0},l='ar')}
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
    for m in ('eleven_flash_v2_5','eleven_multilingual_v2','eleven_v3'):
        b={'text':text,'model_id':m}
        if m!='eleven_multilingual_v2': b['language_code']=l
        t=time.time();r=requests.post(f'{B}text-to-speech/{V}/stream?output_format=mp3_44100_128',headers=H,json=b,timeout=60)
        if not r.ok: out.append(f'{l} {m} {r.status_code} {r.text[:140]}');continue
        z=time.time()-t;open('x.mp3','wb').write(r.content);x=emb('x.mp3');print(f'FILE {l}_{m} '+base64.b64encode(r.content).decode())
        q=requests.post(B+'speech-to-text',headers=H,data={'model_id':'scribe_v2','language_code':l,'timestamps_granularity':'none'},files={'file':open('x.mp3','rb')}).json().get('text')
        out.append(f"{l} {m}: "+(f"like preview {float(ref[0]@x[0]):.3f} " if ref else '')+f"pitch {x[1]:.0f}±{x[2]:.0f} {x[3]:.1f}s all {z:.2f}s heard: {q}")
for s in range(0,len(out),9): print('::notice::'+'%0A'.join(o.replace('\n',' ') for o in out[s:s+9]))
