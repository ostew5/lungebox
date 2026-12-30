import numpy as np
def fill(v,f,lo,n,r):
    """Which cells lie inside a closed surface: crossings are counted along x, triangle by triangle."""
    p=(v-lo)/r+np.array([0,1.3e-4,1.7e-4]);t=p[f];w=np.zeros((n[0]+1,n[1],n[2]),np.int16);a=t[:,:,1:].min(1);b=t[:,:,1:].max(1);ok=(b>=0).all(1)&(a<=np.array(n[1:])-1).all(1);t=t[ok];a=np.clip(np.ceil(a[ok]),0,None).astype(int);b=np.minimum(np.floor(b[ok]).astype(int),np.array(n[1:])-1);k=np.maximum(b-a+1,0);m=k[:,0]*k[:,1]
    t,a,k,m=[q[m>0] for q in (t,a,k,m)]
    for s in range(0,len(t),200000):
        T,A,K,M=t[s:s+200000],a[s:s+200000],k[s:s+200000],m[s:s+200000];i=np.repeat(np.arange(len(T)),M);j=np.arange(len(i))-np.repeat(np.cumsum(M)-M,M);y=A[i,0]+j//K[i,1];z=A[i,1]+j%K[i,1]
        P=T[i];e1=P[:,1,1:]-P[:,0,1:];e2=P[:,2,1:]-P[:,0,1:];d=np.c_[y,z]-P[:,0,1:];D=e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0];g=np.abs(D)>1e-12;D=np.where(g,D,1);u=(d[:,0]*e2[:,1]-d[:,1]*e2[:,0])/D;q=(e1[:,0]*d[:,1]-e1[:,1]*d[:,0])/D;g&=(u>=0)&(q>=0)&(u+q<=1)
        x=P[:,0,0]+u*(P[:,1,0]-P[:,0,0])+q*(P[:,2,0]-P[:,0,0]);np.add.at(w,(np.clip(np.ceil(x[g]),0,n[0]).astype(int),y[g],z[g]),-np.sign(D[g]).astype(np.int16))
    return np.cumsum(w,0)[:-1]
