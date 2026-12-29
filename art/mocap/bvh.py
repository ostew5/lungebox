import sys,numpy as np,cv2
def load(f):
    L=open(f).read().split('\n'); J=[];st=[];i=0
    while 'MOTION' not in L[i]:
        t=L[i].split()
        if t and t[0] in('ROOT','JOINT','End'): J.append(dict(n=t[1] if t[0]!='End' else J[st[-1]]['n']+'_end',p=st[-1] if st else -1,ch=[])); st.append(len(J)-1)
        elif t and t[0]=='OFFSET': J[st[-1]]['o']=np.array(list(map(float,t[1:])))
        elif t and t[0]=='CHANNELS': J[st[-1]]['ch']=t[2:]
        elif t and t[0]=='}': st.pop()
        i+=1
    n=int(L[i+1].split()[1]); dt=float(L[i+2].split()[2]); M=np.array([list(map(float,l.split())) for l in L[i+3:i+3+n]]); return J,M,dt
def fk(J,m):
    P=[];R=[];k=0
    for j in J:
        pos=j['o'].copy(); r=np.eye(3)
        for c in j['ch']:
            v=m[k];k+=1
            if 'position' in c: pos['XYZ'.index(c[0])]=v if j['p']<0 else pos['XYZ'.index(c[0])]
            else:
                a=np.radians(v); s,c_=np.sin(a),np.cos(a); r=r@{'X':np.array([[1,0,0],[0,c_,-s],[0,s,c_]]),'Y':np.array([[c_,0,s],[0,1,0],[-s,0,c_]]),'Z':np.array([[c_,-s,0],[s,c_,0],[0,0,1]])}[c[0]]
        if j['p']<0: P.append(pos);R.append(r)
        else: P.append(P[j['p']]+R[j['p']]@pos);R.append(R[j['p']]@r)
    return np.array(P),R
if __name__=='__main__':
    J,M,dt=load(sys.argv[1]); print(len(M),dt,len(M)*dt,'s',[j['n'] for j in J]); T=[]
    for q in np.linspace(1,len(M)-1,20).astype(int):
        P,_=fk(J,M[q]); im=np.full((300,200,3),255,np.uint8); c=P[0]
        for i,j in enumerate(J):
            if j['p']>=0:
                a,b=[(int(100+(x[0]-c[0])*7.5),int(150-(x[1]-c[1])*7.5)) for x in(P[j['p']],P[i])]; cv2.line(im,a,b,(200,80,0) if 'Left' in j['n'] else (0,80,220) if 'Right' in j['n'] else (0,0,0),3)
        cv2.putText(im,str(q),(4,14),0,.45,(0,0,0),1); T.append(im)
    cv2.imwrite('/tmp/bvh.png',np.vstack([np.hstack(T[:10]),np.hstack(T[10:])]))
