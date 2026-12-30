"""Distance to a set of solids on a 1 mm grid, for many positions at once, in PyTorch. Same as grid_sdf in muscle.py, out to BAND voxels."""
import torch
BAND=16
def inside(v,f,lo,n,R):
    """v: position,point,3. Counts surface crossings along x, so overlapping surfaces count as filled."""
    B=len(v);d=v.device;t=((v-lo[:,None])/R)[:,f].reshape(-1,3,3);b=torch.arange(B,device=d).repeat_interleave(len(f))
    e=torch.tensor([1e-4,1.3e-4],dtype=t.dtype,device=d);q=t[:,:,1:]-e;a=q.amin(1).ceil().long().clamp(min=0);z=torch.minimum(q.amax(1).floor().long(),torch.tensor(n[1:],device=d)-1);m=(z-a+1).clamp(min=0);c=m[:,0]*m[:,1]
    k=torch.arange(len(t),device=d).repeat_interleave(c);j=torch.arange(len(k),device=d)-(c.cumsum(0)-c)[k];y=torch.stack([a[k,0]+j//m[k,1].clamp(min=1),a[k,1]+j%m[k,1].clamp(min=1)],1)
    p=q[k];w=p-y[:,None];X=lambda i,l:w[:,i,0]*w[:,l,1]-w[:,i,1]*w[:,l,0];l=torch.stack([X(1,2),X(2,0),X(0,1)],1);ar=l.sum(1);ok=((l>0).all(1)|(l<0).all(1));k,y,l,ar=k[ok],y[ok],l[ok],ar[ok]
    x=((l/ar[:,None])*t[k][:,:,0]).sum(1).ceil().long().clamp(0,n[0]);W=torch.zeros(B*(n[0]+1)*n[1]*n[2],dtype=torch.int16,device=d)
    W.index_add_(0,((b[k]*(n[0]+1)+x)*n[1]+y[:,0])*n[2]+y[:,1],-torch.sign(ar).to(torch.int16));return W.view(B,n[0]+1,n[1],n[2]).cumsum(1,dtype=torch.int16)[:,:-1]>0
def far(o):
    """Distance in voxels to the nearest True."""
    d=torch.where(o,0.,float(BAND**2))
    for ax in (1,2,3):
        r=d.clone();n=d.shape[ax]
        for k in range(1,min(BAND,n)):
            r.narrow(ax,k,n-k).copy_(torch.minimum(r.narrow(ax,k,n-k),d.narrow(ax,0,n-k)+k*k));r.narrow(ax,0,n-k).copy_(torch.minimum(r.narrow(ax,0,n-k),d.narrow(ax,k,n-k)+k*k))
        d=r
    return d.sqrt()
def blur(q):
    w=torch.exp(-torch.arange(-4,5.)**2/2);w=(w/w.sum()).tolist()
    for ax in (1,2,3):
        n=q.shape[ax];i=torch.arange(n,device=q.device);r=0
        for k in range(-4,5): j=i+k;j=torch.where(j<0,-1-j,j);j=torch.where(j>=n,2*n-1-j,j);r=r+w[k+4]*q.index_select(ax,j)
        q=r
    return q
def field(x,solids,R=.001,pad=.018,most=60e6):
    """x: the muscle's points per position (the grid only covers these); solids: (points per position, faces)."""
    lo=torch.floor((x.amin(1)-pad)/R)*R;n=((x.amax(1)-x.amin(1)).amax(0)+2*pad+R).div(R).ceil().long().tolist();k=max(1,int(most//(n[0]*n[1]*n[2])));out=[]
    for i in range(0,len(x),k):
        o=False
        for v,f in solids: o=o|inside(v[i:i+k],f,lo[i:i+k],n,R)
        out.append(blur((far(o)-far(~o))*R))
    return torch.cat(out),lo
