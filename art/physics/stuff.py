"""Fills a shape with even tetrahedra (isosurface stuffing, Labelle and Shewchuk 2007): a regular lattice, whose points near the surface are moved onto it
and whose remaining crossings are cut. No slivers and no tiny pieces, whatever the surface looks like."""
import numpy as np
from scipy.ndimage import map_coordinates
def lattice(lo,hi,a):
    n=np.ceil((hi-lo)/a).astype(int)+2;A=n+1;ia=lambda i,j,k:(i*A[1]+j)*A[2]+k;nA=int(np.prod(A));ib=lambda i,j,k:nA+(i*n[1]+j)*n[2]+k
    g=np.stack(np.meshgrid(*[np.arange(q) for q in A],indexing='ij'),-1).reshape(-1,3);b=np.stack(np.meshgrid(*[np.arange(q) for q in n],indexing='ij'),-1).reshape(-1,3);X=np.concatenate([lo+(g-.5)*a,lo+b*a]);T=[]
    for ax in range(3):   # two neighbouring cell middles and one edge of the face between them
        u,v=(ax+1)%3,(ax+2)%3;c=b[b[:,ax]<n[ax]-1];d=c.copy();d[:,ax]+=1;q=[]
        for s,t in ((0,0),(1,0),(1,1),(0,1)): w=d.copy();w[:,u]+=s;w[:,v]+=t;q.append(ia(*w.T))
        for k in range(4): T.append(np.stack([ib(*c.T),ib(*d.T),q[k],q[(k+1)%4]],1))
    return X,np.concatenate(T)
def stuff(sd,lo,r,a):
    """sd: signed distance on a grid of spacing r from lo, below zero inside. a: lattice spacing."""
    at=lambda p:map_coordinates(sd,((p-lo)/r).T,order=1,mode='nearest');inside=np.argwhere(sd<0);X,T=lattice(lo+(inside.min(0)-1)*r,lo+(inside.max(0)+1)*r,a);f=at(X);T=T[(f[T]<0).any(1)];nA=(T.min(),0)
    e=np.unique(np.sort(np.concatenate([T[:,[i,j]] for i in range(4) for j in range(i)]),1),axis=0);L=np.linalg.norm(X[e[:,0]]-X[e[:,1]],axis=1);k=(f[e[:,0]]<0)!=(f[e[:,1]]<0);e,L=e[k],L[k];al=np.where(L>.95*a,.24999,.41189)
    t=f[e[:,0]]/(f[e[:,0]]-f[e[:,1]]);P=X[e[:,0]]+t[:,None]*(X[e[:,1]]-X[e[:,0]]);v=np.concatenate([e[:,0],e[:,1]]);d=np.concatenate([t,1-t]);ok=d<np.concatenate([al,al]);v,d,Q=v[ok],(d*np.concatenate([L,L]))[ok],np.concatenate([P,P])[ok];o=np.lexsort((d,v));u,i=np.unique(v[o],return_index=True)
    X=X.copy();X[u]=Q[o][i];f=f.copy();f[u]=0;s=np.sign(f[T]).astype(int);out=[];N=len(X);C={};new=[]
    keep=(s<=0).all(1)&(s<0).any(1);out.append(T[keep]);mix=(s<0).any(1)&(s>0).any(1);T,s=T[mix],s[mix]
    E=np.sort(np.concatenate([T[:,[i,j]] for i in range(4) for j in range(i)]),1);sg=np.sign(f[E]);E=np.unique(E[(sg[:,0]*sg[:,1])<0],axis=0);w=f[E[:,0]]/(f[E[:,0]]-f[E[:,1]]);X=np.concatenate([X,X[E[:,0]]+w[:,None]*(X[E[:,1]]-X[E[:,0]])]);key=E[:,0]*N+E[:,1]
    cut=lambda p,q:N+np.searchsorted(key,np.minimum(p,q)*N+np.maximum(p,q));o=np.argsort(s,1,kind='stable');T=np.take_along_axis(T,o,1);s=np.take_along_axis(s,o,1);n=(s<0).sum(1);z=(s==0).sum(1)
    def quad(p,q,q2,p2,apex):   # split along the diagonal from the lowest numbered corner, so neighbours agree
        m=np.minimum(p,q2)<np.minimum(q,p2);return [np.stack([p,q,np.where(m,q2,p2),apex],1),np.stack([np.where(m,p,q),q2,p2,apex],1)]
    def prism(a1,a2,a3,b1,b2,b3):
        A=np.stack([a1,a2,a3,b1,b2,b3],1);m=A.argmin(1);R=np.array([[0,1,2,3,4,5],[1,2,0,4,5,3],[2,0,1,5,3,4],[3,5,4,0,2,1],[4,3,5,1,0,2],[5,4,3,2,1,0]]);A=np.take_along_axis(A,R[m],1);return [A[:,[0,3,4,5]]]+quad(A[:,1],A[:,2],A[:,5],A[:,4],A[:,0])
    k=n==1;t=T[k];zz=z[k]
    if k.any(): q=[t[:,0]]+[np.where(s[k][:,j]==0,t[:,j],0) for j in (1,2,3)];q=[q[0]]+[np.where(s[k][:,j]==0,t[:,j],cut(t[:,0],np.where(s[k][:,j]==0,t[:,3],t[:,j]))) for j in (1,2,3)];out.append(np.stack(q,1))
    t=T[(n==2)&(z==0)];out+=prism(t[:,0],cut(t[:,0],t[:,2]),cut(t[:,0],t[:,3]),t[:,1],cut(t[:,1],t[:,2]),cut(t[:,1],t[:,3])) if len(t) else []
    t=T[(n==2)&(z==1)];out+=quad(t[:,0],t[:,1],cut(t[:,1],t[:,3]),cut(t[:,0],t[:,3]),t[:,2]) if len(t) else []
    t=T[n==3];out+=prism(t[:,0],t[:,1],t[:,2],cut(t[:,0],t[:,3]),cut(t[:,1],t[:,3]),cut(t[:,2],t[:,3])) if len(t) else []
    T=np.concatenate(out);p=X[T];V=np.linalg.det(np.stack([p[:,i]-p[:,0] for i in (1,2,3)],2));T[V<0]=T[V<0][:,[0,2,1,3]];T=T[np.abs(V)>1e-9*a**3];u,i=np.unique(T,return_inverse=True);return X[u],i.reshape(-1,4)
if __name__=='__main__':
    n=60;g=np.stack(np.meshgrid(*[np.arange(n)]*3,indexing='ij'),-1)*.001;c=.0295
    for name,sd,v in (('ball',np.linalg.norm(g-c,axis=3)-.02,4/3*np.pi*.02**3),('sheet',np.maximum(np.abs(g[...,0]-c+.1*(g[...,1]-c))-.0025,np.linalg.norm(g-c,axis=3)-.024),0)):
        X,T=stuff(sd,np.zeros(3),.001,.004);p=X[T];V=np.linalg.det(np.stack([p[:,k]-p[:,0] for k in (1,2,3)],2))/6;e=((p[:,[0,0,0,1,1,2]]-p[:,[1,2,3,2,3,3]])**2).sum(2).mean(1)
        s4=np.sort(np.concatenate([T[:,[0,2,1]],T[:,[0,1,3]],T[:,[0,3,2]],T[:,[1,2,3]]]),1);_,k=np.unique(s4,axis=0,return_counts=True);A=np.unique(s4,axis=0)[k==1];ed=np.sort(np.concatenate([A[:,[0,1]],A[:,[1,2]],A[:,[0,2]]]),1);_,m=np.unique(ed,axis=0,return_counts=True)
        print(name,len(T),'volume',V.sum()*1e6,v*1e6,'worst',(6*np.sqrt(2)*V/e**1.5).min(),'smallest/median',V.min()/np.median(V),'faces shared by',np.unique(k),'skin edges',np.unique(m))
