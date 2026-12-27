import os,requests,librosa,base64,numpy as np
from transformers import pipeline
K=os.environ['KEY'].strip();V=os.environ['VOICE']
g=pipeline('audio-classification','MIT/ast-finetuned-audioset-10-10-0.4593')
L={'laugh':['[laughs]','[laughs] هههههه!','[laughs harder] هاهاهاها!','[laughing] هاها، هاهاها.','[big laugh] ههههههه'],'chuckle':['[chuckles]','[chuckles] هه هه.','[light chuckle] ههه.'],'sigh':['[sighs]','[sighs] هااه.','[exhales deeply] هاه...','[sighs] آه...'],'breath':['[inhales]','[takes a deep breath]'],'hmm':['[thoughtful] همممم...'],'gasp':['[gasps] هاه!']}
out=[]
def say(text,st):
    return requests.post(f'https://api.elevenlabs.io/v1/text-to-speech/{V}?output_format=mp3_44100_64',headers={'xi-api-key':K},json={'text':text,'model_id':'eleven_v3','language_code':'ar','voice_settings':{'stability':st}},timeout=60)
for kind,texts in L.items():
    for i,t in enumerate(texts):
        for st in (0.0,.5):
            n=f'{kind}{i}{"a" if st==0 else "b"}';r=say(t,st)
            if not r.ok: out.append(f'{n} {r.status_code} {r.text[:120]}');continue
            open('x.mp3','wb').write(r.content);y,sr=librosa.load('x.mp3',sr=16000)
            top=g({'raw':y,'sampling_rate':16000},top_k=5)
            print(f'FILE {n} '+base64.b64encode(r.content).decode())
            out.append(f'{n} {len(y)/sr:.1f}s '+', '.join(f"{b['label']} {b['score']:.2f}" for b in top))
r=requests.post(f'https://api.elevenlabs.io/v1/text-to-speech/{V}?output_format=mp3_44100_64',headers={'xi-api-key':K},json={'text':'هلا والله، شلونك اليوم؟ قول لي شنو سويت.','model_id':'eleven_flash_v2_5','language_code':'ar'})
open('x.mp3','wb').write(r.content);y,sr=librosa.load('x.mp3',sr=16000);f,_,_=librosa.pyin(y,fmin=60,fmax=400,sr=sr);out.append(f'pitch median {np.nanmedian(f):.0f} Hz')
print('::notice::'+'%0A'.join(out))
