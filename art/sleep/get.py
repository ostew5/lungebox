"""Breathing channels and sleep stages from the PhysioNet 2018 challenge, shrunk to 10 Hz so a whole night is small. The raw file is deleted straight away."""
import sys,os,subprocess,numpy as np,random
from scipy.signal import decimate
import wfdb
from concurrent.futures import ProcessPoolExecutor
B='https://physionet-open.s3.amazonaws.com/challenge-2018/1.0.0/training'; W='/tmp/psg/raw'; O='/tmp/psg/out'
def one(r):
    o=f'{O}/{r}.npz'
    if os.path.exists(o): return
    try:
        for e in ('hea','mat','arousal'): subprocess.run(['curl','-sf','--retry','3','-m','300','-o',f'{W}/{r}.{e}',f'{B}/{r}/{r}.{e}'],check=True)
        h=[l.split() for l in open(f'{W}/{r}.hea').read().strip().split('\n')]; n=int(h[0][3]); names=[l[8] for l in h[1:]]
        m=np.memmap(f'{W}/{r}.mat',dtype='<i2',mode='r',offset=24,shape=(n,len(names))); d={}
        for c in ('AIRFLOW','CHEST','ABD','Chin1-Chin2'):
            x=np.asarray(m[:,names.index(c)],dtype=np.float32)
            if c.startswith('Chin'): x=np.abs(x-np.convolve(x,np.ones(41)/41,'same')); x=x[:len(x)//20*20].reshape(-1,20).mean(1)
            else: x=decimate(decimate(x,5,ftype='fir'),4,ftype='fir')
            d[c]=x.astype(np.float32)
        a=wfdb.rdann(f'{W}/{r}','arousal'); st=np.full(n//6000,-1,np.int8); M={'W':0,'N1':1,'N2':1,'N3':2,'R':3}; ev=[(s,M[x.strip('\x00 ')]) for s,x in zip(a.sample,a.aux_note) if x.strip('\x00 ') in M]
        for i,(s,v) in enumerate(ev):
            e=ev[i+1][0] if i+1<len(ev) else n
            st[round(s/6000):max(round(s/6000)+1,round(e/6000))]=v
        np.savez_compressed(o,air=d['AIRFLOW'],chest=d['CHEST'],abd=d['ABD'],chin=d['Chin1-Chin2'],stage=st)
    except Exception as e: print(r,repr(e),flush=True)
    finally:
        for e in ('hea','mat','arousal'):
            try: os.remove(f'{W}/{r}.{e}')
            except OSError: pass
if __name__=='__main__':
    L=[x.strip().strip('/') for x in open('/tmp/psg/RECORDS') if x.strip()]; random.seed(1); random.shuffle(L)
    with ProcessPoolExecutor(4) as p: list(p.map(one,L[:int(sys.argv[1])]))
