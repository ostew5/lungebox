"""Turns a sleep-lab night into what a phone beside the bed might measure: ten loudness readings a second.
Air moving past the nose is what makes breathing audible, so loudness follows the airflow channel. Movement comes from the chest and chin channels, and the room, the distance and passing noises are made up at random.
This is a stand-in for real bedroom sound, and the biggest reason to doubt the scores in README.md.    python sound.py IN OUT COPIES"""
import sys,os,glob,numpy as np
from scipy.ndimage import uniform_filter1d as avg, percentile_filter
from concurrent.futures import ProcessPoolExecutor
def roll_median(x,w):  # coarse, as it only sets a level
    k=max(1,w//40); y=np.array([np.median(x[max(0,i-w//2):i+w//2]) for i in range(0,len(x),k)]); return np.interp(np.arange(len(x)),np.arange(0,len(x),k),y)
def loud(d,rng,snr=None):
    air=d['air'].astype(float); n=len(air); f=air-avg(air,60); f=avg(f,3); m=np.median(np.abs(f))+1e-9
    # one direction of the breath is usually louder than the other
    gain=np.where(f>0,1,10**(-rng.uniform(0,12)/10)); 
    if rng.random()<.5: gain=1/gain
    p=gain*(np.abs(f)/m)**rng.uniform(2,3); p/=np.percentile(p,80)
    snr=rng.uniform(-3,20) if snr is None else snr; slow=np.interp(np.arange(n),np.linspace(0,n,12),rng.normal(0,2.5,12))   # turning over, moving nearer
    p=np.minimum(p,300)*10**((snr+slow)/10)
    room=10**(np.interp(np.arange(n),np.linspace(0,n,20),rng.normal(0,.7,20))/10)*rng.gamma(40,1/40,n)
    chest=np.abs(d['chest']-avg(d['chest'].astype(float),60)); chest=avg(chest,10); c=chest/(roll_median(chest,3000)+1e-9); e=avg(d['chin'].astype(float),5); e=e/(roll_median(e,3000)+1e-9)
    move=np.clip(np.maximum(c-2.5,0)*2+np.maximum(e-2.5,0),0,30)**1.5*10**(rng.uniform(-3,12)/10)
    for _ in range(rng.poisson(n/36000*rng.uniform(1,15))):
        i=rng.integers(n); w=int(rng.uniform(5,200)); p[i:i+w]+=10**(rng.uniform(5,28)/10)*rng.uniform(.2,1)
    y=10*np.log10(room+p+move); y=np.round(y*2)/2+30
    if rng.random()<.15: i=rng.integers(n); y[i:i+int(rng.uniform(600,12000))]=np.nan
    return y.astype(np.float32)
def one(a):
    f,out,copies=a; r=os.path.basename(f)[:-4]
    if os.path.exists(f'{out}/{r}.stage'): return
    d=np.load(f); s=d['stage']; n=min(len(s),len(d['air'])//300)
    if (s[:n]>=0).sum()<400 or np.median(np.abs(np.diff(d['air'])))==0: return  # too short, or the airflow sensor fell off
    for c in range(copies): loud(d,np.random.default_rng([c]+[ord(x) for x in r]))[:n*300].tofile(f'{out}/{r}.{c}.f32')
    s[:n].tofile(f'{out}/{r}.stage')
if __name__=='__main__':
    os.makedirs(sys.argv[2],exist_ok=True)
    with ProcessPoolExecutor() as p: list(p.map(one,[(f,sys.argv[2],int(sys.argv[3])) for f in sorted(glob.glob(sys.argv[1]+'/*.npz'))],chunksize=1))
