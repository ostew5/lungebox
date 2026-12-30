"""How the shoulder's bones move as the arm goes up, seen from the upper arm (which stays put, so the elbow muscles carry on unchanged).
Collarbone and shoulder blade turns are the ones the app's figures use (girdle in art/bodies/src/body_src.js, after Ludewig 2009 and McClure 2001)."""
import numpy as np
GH=np.array([.1617,.522,-.0354]);AC=np.array([.154,.556,-.0332]);SC=np.array([.0127,.5435,.0311]);DOWN=np.array([.097,-.282,0]);DOWN/=np.linalg.norm(DOWN);REST=np.degrees(np.arccos(-DOWN[1]))   # ball of the joint, two ends of the collarbone, the arm as modelled: 19 degrees out
def turn(ax,deg):
    k=np.asarray(ax,float);k=k/np.linalg.norm(k);t=np.radians(deg);C=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);return np.eye(3)+np.sin(t)*C+(1-np.cos(t))*C@C
share=lambda E:(0 if E<20 else (E-20)**2/40 if E<40 else E-30)/150
def pose(E,front=30.,roll=None):
    """E: how far the arm is from hanging, degrees. front: how far forward of straight out to the side it goes up. roll: how far the upper arm turns outward on the way, which clears the bump by the joint.
    Returns turn and shift of upper arm, shoulder blade and collarbone, first from the chest, then from the upper arm."""
    d=share(E)-share(REST);s=np.clip((np.radians(E)-1.9)/1.1,0,1);s=s*s*(3-2*s);roll=np.clip((E-REST)/90,0,1)*35 if roll is None else roll
    clav=turn([0,1,0],20*d)@turn([0,0,1],11*d+8*s)@turn([1,0,0],-31*d);scap=turn([0,1,0],6*d)@turn([-.5,0,.87],48*d)@turn([.87,0,.5],-21*d)
    ac=SC+clav@(AC-SC);gh=ac+scap@(GH-AC);q=np.clip((E-REST)/30,0,1)*np.radians(front);out=np.array([np.cos(q),0,np.sin(q)]);to=-np.cos(np.radians(E))*np.array([0,1.,0])+np.sin(np.radians(E))*out
    ax=np.cross(DOWN,to);R=np.eye(3) if np.linalg.norm(ax)<1e-9 else turn(ax,np.degrees(np.arccos(np.clip(DOWN@to,-1,1))));R=R@turn(DOWN,-roll)
    chest={0:(R,gh-R@GH),2:(scap,ac-scap@AC),3:(clav,SC-clav@SC)};return chest,{k:(R.T@a,R.T@(b-chest[0][1])) for k,(a,b) in chest.items()}
