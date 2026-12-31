"""Works through a list of poses on every graphics card at once, one per card. No internet needed; needs Python 3.9 or newer with numpy, scipy and torch.
    python farm.py check            a two-minute test on every card
    python farm.py run 20           the real thing, stopping cleanly after 20 hours
    python farm.py status           what is done, stuck and left
Run it again after a crash or a stop and it carries on: finished poses are skipped and half-done ones continue from their last saved step.
jobs.json lists the poses, most useful first. Everything is written to results/, one folder per pose: every step, the log, and DONE or STUCK."""
import os,sys,json,time,threading,subprocess,shutil
HERE=os.path.dirname(os.path.abspath(__file__));RES=os.path.join(HERE,'results');STALL=float(os.environ.get('STALL','60'))*60
def cards():
    if os.environ.get('CARDS'): return os.environ['CARDS'].split(',')
    q=subprocess.run([sys.executable,'-c','import torch;print(torch.cuda.device_count())'],capture_output=True,text=True);n=int((q.stdout.split() or ['0'])[-1])
    if not n: sys.exit('No graphics card that torch can use. '+q.stderr[-300:])
    return [str(i) for i in range(n)]
def state(j,res):
    f=os.path.join(res,j['name']);return 'done' if os.path.exists(f+'/DONE') else 'stuck' if os.path.exists(f+'/STUCK') else 'part' if os.path.exists(f+'/last.npz') else 'new'
def work(card,j,res,end,procs):
    """One pose. A second try carries on from the last saved step; a pose that stalls or fails twice is marked and left."""
    f=os.path.join(res,j['name']);os.makedirs(f+'/steps',exist_ok=True);last=f+'/last.npz';log=f+'/log.txt'
    for go in range(2):
        e={**os.environ,'ONLY':j.get('only','r|a|e|i|o'),'WORK':j.get('work','nothing'),'BEND':j.get('bend','0,0,0,0,0,0'),'OUT':last,'EACH':f+'/steps',**{k.upper():j[k] for k in ('sweep','then') if k in j},'PYTHONUNBUFFERED':'1','CUDA_VISIBLE_DEVICES':'' if card.startswith('cpu') else card}
        e.pop('FROM',None)
        if os.path.exists(last): shutil.copy(last,f+'/start.npz');e['FROM']=f+'/start.npz'
        arg=[sys.executable,'-u',os.path.join(HERE,'body.py'),os.path.join(HERE,j['set']),str(j.get('elbow',0)),str(j.get('effort',0))]+([str(j['raise'])] if 'raise' in j else [])
        with open(log,'a') as o:
            o.write(f'--- card {card}, try {go+1}, {time.ctime()}\n');o.flush();p=subprocess.Popen(arg,env=e,stdout=o,stderr=subprocess.STDOUT,cwd=HERE);procs.append(p);why=''
            while p.poll() is None:
                time.sleep(1)
                if time.time()>end: why='time';p.kill();p.wait()
                elif time.time()-os.path.getmtime(log)>STALL: why='stalled';p.kill();p.wait()
            procs.remove(p)
        if why=='time': return 'stopped at the time limit'
        if p.returncode==0: open(f+'/DONE','w').write(time.ctime());return 'done'
        why=why or f'failed with code {p.returncode}'
    open(f+'/STUCK','w').write(why);return why
def run(jobs,hours,res=RES):
    os.makedirs(res,exist_ok=True);end=time.time()+hours*3600;todo=[j for j in jobs if state(j,res) in ('new','part')];lock=threading.Lock();procs=[];t0=time.time();print(f'{len(todo)} to do, {len(jobs)-len(todo)} already finished',flush=True)
    def one(card):
        while time.time()<end:
            with lock:
                if not todo: return
                j=todo.pop(0)
            t=time.time();print(f'{time.strftime("%H:%M")} card {card} starts {j["name"]}',flush=True)
            try: r=work(card,j,res,end,procs)
            except Exception as x: r=f'error: {x}'
            print(f'{time.strftime("%H:%M")} card {card} {j["name"]}: {r}, {(time.time()-t)/60:.0f} min, {len(todo)} waiting',flush=True)
    T=[threading.Thread(target=one,args=(c,),daemon=True) for c in cards()];[t.start() for t in T]
    try:
        while any(t.is_alive() for t in T): time.sleep(.5)
    except KeyboardInterrupt: print('stopping; run it again to carry on');[p.kill() for p in list(procs)]
    print(f'finished in {(time.time()-t0)/3600:.2f} h',{k:sum(state(j,res)==k for j in jobs) for k in ('done','stuck','part','new')},flush=True)
if __name__=='__main__':
    what=sys.argv[1] if len(sys.argv)>1 else ''
    if what=='check':
        j=json.load(open(os.path.join(HERE,'check.json')));c=cards();res=os.path.join(HERE,'check-results');shutil.rmtree(res,ignore_errors=True);jobs=[{**j,'name':f'card{i}'} for i in range(len(c))];run(jobs,.5,res);ok=all(state(q,res)=='done' for q in jobs)
        free=shutil.disk_usage(HERE).free/1e9;print(f'free disk {free:.0f} GB');print('ALL GOOD, ready for: python farm.py run HOURS' if ok else 'SOMETHING FAILED, see check-results/*/log.txt')
    elif what in ('run','status'):
        jobs=json.load(open(os.path.join(HERE,'jobs.json')))
        if what=='run': run(jobs,float(sys.argv[2]) if len(sys.argv)>2 else 1e4)
        else:
            for j in jobs: print(state(j,RES).ljust(6),j['name'])
    else: print(__doc__)
