"""Makes the runs for training: python trial.py all-muscles-solid.npz folder 16 [arm|leg|back]
Every run gets its own made-up person, its own place to move to and its own tensions, spread evenly over what is possible, and farm.py then works through folder/jobs.json. Reads nothing but the set. A fifth argument makes another batch: python trial.py set folder 32 arm 1."""
import sys,os,json,numpy as np
from scipy.stats import qmc
from size import size,plain
from build import bulk
from body import SHOULDER,JOINTS
WHO=dict(height=(1.5,2.0),uarm=(.85,1.15),fore=(.85,1.15),thigh=(.85,1.18),shin=(.85,1.1),trunk=(.86,1.14),shoulder=(.9,1.12),hip=(.88,1.15),ribs=(.88,1.12),depth=(.85,1.1),frame=(.9,1.1),muscle=(.8,1.9),limbs=(.85,1.2))   # height in metres; lengths against what that height gives in our proportions; muscle: how thick, limbs: arms and legs against trunk
GO=dict(arm=dict(lift=(5,150),front=(-60,60),roll=(-30,30),elbow=(0,140),palm=(0,80)),leg=dict(hip=(-10,110),knee=(0,130),ankle=(-30,20),hipout=(-10,40),hipturn=(-25,35)),back=dict(back=(-15,50),neck=(-30,45),lean=(-20,20),turn=(-8,8),necklean=(-25,25),neckturn=(-50,50)))
TEAM=dict(arm=['biceps brachii|Brachialis','triceps brachii','Clavicular part of deltoid','Acromial part of deltoid','Scapular spinal part of deltoid','Clavicular head of pectoralis','Sternocostal head of pectoralis|(Abdominal part','Latissimus|Teres major','Descending part of trap','Transverse part of trap|Rhomboid','Ascending part of trap|Serratus anterior','upraspinatus|nfraspinatus|Teres minor|ubscapularis'],
    leg=['Gluteus maximus','Gluteus medius|Gluteus minimus|Tensor fasciae','Rectus femoris','Vastus','Long head of biceps femoris|Semi|Short head of biceps femoris','Adductor|Pectineus|Gracilis','Iliacus|Psoas|Sartorius','gastrocnemius|Soleus|Calcaneal','Tibialis anterior|Extensor'],back=['Rectus abdominis','abdominal oblique|Transversus abdominis','Longissimus|Iliocostalis|Spinalis|Multifidus','Quadratus lumborum|Psoas'])
def levels(u):   # half the teams rest, the others work at anything from a little to flat out
    return lambda names:'|'.join(f'{n}:{(v-.5)*2:.2f}' for t,v in zip(names,u) if v>.5 for n in t.split('|')) or 'none:0'
def main(src,folder,n,part='arm',seed=0):
    z=np.load(src);o=plain(z);n=int(n);go=GO[part];team=TEAM[part];d=len(WHO)+len(go)+3*len(team);U=qmc.LatinHypercube(d,seed=int(seed)).random(n);os.makedirs(folder+'/sets',exist_ok=True);jobs=[];names=[str(q) for q in z['names']]
    only=SHOULDER if part=='arm' else os.environ['ONLY'];ks=[i for i,q in enumerate(names) if any(k in q for k in only.split('|'))]
    small=dict(names=z['names'][ks],bones=z['bones'],**{k:z[k] for k in z.files if k[:2] in('bv','bf')},**{f'{k}{a}':z[f'{k}{i}'] for a,i in enumerate(ks) for k in ('X','T','end','on','fib','flow','phi') if f'{k}{i}' in z.files})
    for r,u in enumerate(U):
        for shrink in (1.,.7,.4,.2):   # a body the muscles can't be bent to is brought nearer to ours, and noted
            p={k:me+(a+(b-a)*v-me)*shrink for (k,(a,b)),v in zip(WHO.items(),u) for me in (1.751 if k=='height' else 1.,)};h=p['height']/1.751;w={k:o[k]*h*p[k] for k in o};w.update(height=p['height'],ribs=h*p['ribs'],depth=h*p['depth'],frame=p['frame']);s,bad=size(small,w);m=p['muscle'];l=m*p['limbs'];bad+=bulk(s,dict(uarm=l,fore=l,thigh=l,shin=l,trunk=m))
            if not bad: break
        # after the first batch, more poses near the ends of what a joint can do: the model was worst there
        c=len(WHO);e=u[c:c+len(go)];e=.5+.5*np.sign(e-.5)*abs(2*e-1)**.6 if int(seed) else e;q={k:round(float(a+(b-a)*v),1) for (k,(a,b)),v in zip(go.items(),e)};c+=len(go);
        if part=='leg': q['hip']=min(q['hip'],round(75+.45*q['knee'],1))   # with a straight knee the hamstrings stop the hip well short
        T=[levels(u[c+i*len(team):c+(i+1)*len(team)])(team) for i in range(3)];name=f'{part}{int(seed)*1000+r:04d}';np.savez_compressed(f'{folder}/sets/{name}.npz',**s)
        bend=','.join(str(q.get(k,0.)) for k in JOINTS);jobs.append(dict(name=name,set=f'sets/{name}.npz',only=only,elbow=q.get('elbow',0.),bend=bend,sweep=T[0],then=T[1]+';'+T[2],body={k:round(float(v),4) for k,v in w.items()},muscle=round(m,2),limbs=round(l,2),pose=q,nearer=shrink,**({'raise':q['lift']} if 'lift' in q else {})));print(name,q,{k:round(float(v),2) for k,v in w.items()},'muscle',round(m,2),round(l,2),'bent badly:',bad,'nearer' if shrink<1 else '',flush=True)
    json.dump(jobs,open(folder+'/jobs.json','w'),indent=1)
def again(src,was,folder):
    """Builds the same people of an earlier batch afresh, after a change to size.py or build.py, with the same movements: python trial.py again set.npz old-folder new-folder"""
    z=np.load(src);o=plain(z);jobs=json.load(open(was+'/jobs.json'));os.makedirs(folder+'/sets',exist_ok=True);names=[str(q) for q in z['names']]
    for j in jobs:
        ks=[i for i,q in enumerate(names) if any(k in q for k in j['only'].split('|'))];small=dict(names=z['names'][ks],bones=z['bones'],**{k:z[k] for k in z.files if k[:2] in('bv','bf')},**{f'{k}{a}':z[f'{k}{i}'] for a,i in enumerate(ks) for k in ('X','T','end','on','fib','flow','phi') if f'{k}{i}' in z.files})
        s,bad=size(small,j['body']);m,l=j['muscle'],j['limbs'];bad+=bulk(s,dict(uarm=l,fore=l,thigh=l,shin=l,trunk=m));np.savez_compressed(f"{folder}/{j['set']}",**s);print(j['name'],'muscle',m,l,'bent badly:',bad,flush=True)
    json.dump(jobs,open(folder+'/jobs.json','w'),indent=1)
if __name__=='__main__': again(*sys.argv[2:]) if sys.argv[1]=='again' else main(*sys.argv[1:])
