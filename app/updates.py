"""Windows release client. Feed identity is imported locally and never supplied by the network."""
import hashlib,json,os,re,shutil,subprocess,sys,tempfile,threading,time,urllib.request,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
HOME=ROOT/'.sunny-updates'
LOCK=threading.Lock()
LIMIT=512*1024**2
NEED=['VERSION','Launch SunnyOS.ps1','Start SunnyOS.cmd','source/Sunny.cs','app/updates.py','app/worker.py','web/index.html','runtime/python.exe']
def require(ok,msg):
    if not ok:raise ValueError(msg)
def version(s):
    require(isinstance(s,str) and re.fullmatch(r'(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){2}',s),'Invalid release version.')
    return tuple(map(int,s.split('.')))
def ver(p):
    v=(p/'VERSION').read_text().strip();version(v);return v
def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def save(p,obj):
    tmp=p.with_suffix('.tmp');tmp.write_text(json.dumps(obj),encoding='utf8');tmp.replace(p)
def load(p):
    return json.loads(p.read_text(encoding='utf-8-sig'))
def checkfeed(f):
    require(re.fullmatch('[A-Za-z0-9-]+/[A-Za-z0-9][A-Za-z0-9_.-]*',f['repo']) and
        re.fullmatch(r'<RSAKeyValue><Modulus>[A-Za-z0-9+/=]{342,700}</Modulus><Exponent>AQAB</Exponent></RSAKeyValue>',f['public']),'Invalid publisher file.')
    return dict(repo=f['repo'],public=f['public'])
def ps(script,*args):
    shell=Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
    return subprocess.run([str(shell),'-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',str(script),*map(str,args)],
        cwd=script.parent,creationflags=subprocess.CREATE_NO_WINDOW,timeout=140).returncode
def fetch(url,path,limit):
    require(url.startswith('https://github.com/'),'Invalid release URL.')
    with urllib.request.urlopen(url,timeout=30) as r,path.open('wb') as out:
        require(r.url.startswith('https://'),'Insecure redirect.')
        n=0
        while chunk:=r.read(262144):
            n+=len(chunk);require(n<=limit,'Release too large.');out.write(chunk)
def manifest(f,c):
    require(c in ('stable','beta'),'Unknown channel.')
    with tempfile.TemporaryDirectory(dir=HOME) as td:
        t=Path(td);base='https://github.com/'+f['repo']+'/releases/download/updates/'+c
        fetch(base+'.json',t/'release.json',32768);fetch(base+'.sig',t/'release.sig',1024)
        (t/'public.xml').write_text(f['public'],encoding='ascii')
        require(ps(ROOT/'app/verify.ps1',t)==0,'Signature rejected. No update installed.')
        m=load(t/'release.json')
    version(m['version'])
    require(m['channel']==c and re.fullmatch('[a-f0-9]{64}',m['sha256']) and isinstance(m['notes'],str),'Invalid signed release.')
    return m
def unpack(zpath,target):
    seen=set();total=0
    with zipfile.ZipFile(zpath) as z:
        require(len(z.infolist())<=8000,'Too many files.')
        for i in z.infolist():
            name=i.filename.rstrip('/')
            parts=name.split('/')
            require(all(s and not s.endswith((' ','.')) and not re.search(r'[<>:"\\|?*\x00-\x1f]',s) and not re.match(r'(?i)^(con|prn|aux|nul|com\d|lpt\d)(\.|$)',s) for s in parts)
                and not parts[0].startswith('.') and name.lower() not in seen and i.filename==i.orig_filename
                and (i.external_attr>>28)!=10,'Unsafe or duplicate ZIP path.')
            seen.add(name.lower());total+=i.file_size
            require(total<=2*LIMIT,'Expanded update too large.')
            if i.is_dir():continue
            dst=target.joinpath(*parts);dst.parent.mkdir(parents=True,exist_ok=True)
            with z.open(i) as src,dst.open('xb') as out:shutil.copyfileobj(src,out)
    require(all((target/p).is_file() for p in NEED),'Use a complete SUNNY 6.8+ release ZIP.')
    require(version(ver(target))>version(ver(ROOT)),'This release is not newer. Use Roll back to restore a backup.')
def inventory(p):
    result={}
    for a in p.rglob('*'):
        require(not a.is_symlink() and not getattr(a,'is_junction',lambda:False)(),'Linked folders are unsupported.')
        if a.is_file():result[a.relative_to(p).as_posix()]=digest(a)
    return result
def retry(fn,label):
    for delay in (.25,.5,1,2,3,4,None):
        try:return fn()
        except OSError as e:
            if not isinstance(e,PermissionError) and getattr(e,'winerror',0) not in (5,32,33):raise
            if delay is None:raise PermissionError('Access denied during '+label+'. Close programs using SUNNY files and try again. '+str(e)) from e
            time.sleep(delay)
def swap(root,new,backup):
    # Keep the old tree live until we have a complete snapshot. Never move
    # the runtime or browser directories out from under a Windows process.
    backup.mkdir()
    incoming=inventory(new)
    names={p.name for p in new.iterdir()}|{'web','app','runtime','source','phone','iOS','licenses','Sunny-Browser.exe','.sunny-build-hash','Sunny-build.log'}
    def regular(p):
        require(not p.is_symlink() and not getattr(p,'is_junction',lambda:False)(),'Linked folders are unsupported.')
    def snapshot(p):
        regular(p)
        if p.is_dir():
            for child in p.iterdir():snapshot(child)
        elif p.is_file():
            dst=backup/p.relative_to(root)
            dst.parent.mkdir(parents=True,exist_ok=True)
            retry(lambda:shutil.copyfile(p,dst),'backup of '+p.name)
    for name in names:
        snapshot(root/name)
    old=inventory(backup)
    incoming_names={n.casefold() for n in incoming}
    # Commit the version last. Only remove obsolete files from managed folders.
    pending=[n for n in incoming if incoming[n]!=old.get(n)]
    obsolete=[n for n in old if n.casefold() not in incoming_names and '/' in n]
    changed=[]
    try:
        for name in sorted(pending+obsolete,key=lambda s:s=='VERSION'):
            dst=root/name
            if name in incoming:
                dst.parent.mkdir(parents=True,exist_ok=True)
                retry(lambda:(new/name).replace(dst),'install of '+name)
            else:
                retry(dst.unlink,'retiring '+name)
            changed.append(name)
        for name in pending:
            require(digest(root/name)==incoming[name],'Installed file verification failed: '+name)
    except Exception as cause:
        failures=[]
        for name in reversed(changed):
            dst=root/name
            try:
                if name in old:
                    tmp=new/name
                    tmp.parent.mkdir(parents=True,exist_ok=True)
                    shutil.copyfile(backup/name,tmp)
                    retry(lambda:tmp.replace(dst),'restore of '+name)
                else:retry(dst.unlink,'undo of '+name)
            except Exception:failures.append(name)
        if failures:raise RuntimeError('Recovery incomplete. Backup: '+str(backup)+' | '+', '.join(failures[:3])) from cause
        raise
def apply(root,job,pid):
    import ctypes
    k=ctypes.WinDLL('kernel32',use_last_error=True)
    k.OpenProcess.restype=ctypes.c_void_p
    h=k.OpenProcess(0x100000,False,pid)
    try:
        require(h,'SUNNY exited before the update was ready.')
        (job/'ready').touch()
        require(k.WaitForSingleObject(ctypes.c_void_p(h),90000)==0,'Timed out waiting for SUNNY to close.')
        k.CloseHandle(ctypes.c_void_p(h));time.sleep(1)
        require(inventory(job/'new')==load(job/'files.json'),'Staged files changed.')
        base=root/'.sunny-updates';backup=job/'previous'
        swap(root,job/'new',backup)
        try:
            hashes=inventory(backup)
            pointer=base/'backup.json'
            prior=load(pointer) if pointer.exists() else None
            save(pointer,dict(job=job.name,files=hashes))
            # Newer builds publish a readiness marker after the dashboard loads.
            # Older rollback builds retain the existing process-alive check.
            handshake=version(ver(root))>=(7,5,0)
            marker=job/'startup-ready'
            cmd=[str(root/'Sunny-Browser.exe')]
            if handshake:cmd.append('--update-ready='+job.name)
            proc=subprocess.Popen(cmd,cwd=root)
            if handshake:
                deadline=time.monotonic()+45
                while time.monotonic()<deadline and not marker.is_file() and proc.poll() is None:time.sleep(.25)
                if not marker.is_file() or proc.poll() is not None:
                    if proc.poll() is None:proc.terminate();proc.wait(timeout=10)
                    raise RuntimeError('The new dashboard did not confirm startup. Restoring the previous build.')
            else:
                time.sleep(5)
                require(proc.poll() is None,'New app exited early.')
        except Exception:
            swap(root,backup,job/'failed')
            if 'prior' in locals():
                if prior:save(pointer,prior)
                else:pointer.unlink(missing_ok=True)
            subprocess.Popen([str(root/'Sunny-Browser.exe')],cwd=root)
            raise
        (job/'completed').touch()
    except Exception as e:
        try:(job/'update-error.txt').write_text(str(e),encoding='utf8')
        except OSError:pass
        ctypes.windll.user32.MessageBoxW(None,str(e),'SUNNY update',16)
def handoff(job):
    # Independent interpreter so Windows can release the installed runtime.
    shutil.copytree(ROOT/'runtime',job/'runner')
    shutil.copyfile(ROOT/'app/updates.py',job/'apply.py')
    proc=subprocess.Popen([str(job/'runner/pythonw.exe'),'-B',str(job/'apply.py'),str(ROOT),str(os.getppid())],cwd=job)
    for _ in range(100):
        if (job/'ready').exists():return
        require(proc.poll() is None,'Update helper failed to start.')
        time.sleep(.1)
    proc.terminate();raise RuntimeError('Update helper timed out.')
def action(d):
    require(LOCK.acquire(False),'Another update task is running.')
    try:return run(d)
    except PermissionError as err:
        target=Path(err.filename).name if err.filename else 'update process'
        raise ValueError('Access denied: '+target+' | '+str(err)) from err
    finally:LOCK.release()
def cleanup_completed(home):
    """Reclaim only completed updater scratch space; never delete the active rollback."""
    def linked(p):
        return p.is_symlink() or getattr(p,'is_junction',lambda:False)()
    def completed(p):
        marker=p/'completed'
        return p.is_dir() and not linked(p) and marker.is_file() and not linked(marker)
    try:
        if linked(home):return
        pointer=home/'backup.json'
        if linked(pointer) or not pointer.is_file():return
        last=load(pointer)['job']
        if not re.fullmatch(r'build-[a-z0-9_]+',last):return
        current=home/last
        if not completed(current) or not (current/'previous').is_dir() or linked(current/'previous'):return
        for prior in home.glob('build-*'):
            if not re.fullmatch(r'build-[a-z0-9_]+',prior.name) or not completed(prior):continue
            if prior.name!=last:
                shutil.rmtree(prior,ignore_errors=True)
            else:
                for name in ('runner','new'):
                    scratch=prior/name
                    if scratch.is_dir() and not linked(scratch):shutil.rmtree(scratch,ignore_errors=True)
    except (OSError,ValueError,KeyError,TypeError):
        # Cleanup must not block checking for updates or restoring a backup.
        pass
def run(d):
    HOME.mkdir(exist_ok=True)
    config=HOME/'publisher.json';previous=HOME/'backup.json'
    op=d['op'];c=d.get('channel','stable')
    if op=='info':cleanup_completed(HOME)
    if op=='connect':
        f=checkfeed(load(Path(d['path'])));save(config,f)
    if op=='disconnect':config.unlink(missing_ok=True)
    f=checkfeed(load(config)) if config.exists() else None
    if op in ('info','connect','disconnect'):
        return dict(version=ver(ROOT),repo=f['repo'] if f else '',backup=previous.exists())
    if op in ('check','online'):
        require(f,'Connect a publisher first.')
        m=manifest(f,c)
        require(version(m['version'])>version(ver(ROOT)) or op=='check','No newer release.')
        if op=='check':return dict(newer=version(m['version'])>version(ver(ROOT)),version=m['version'],notes=m['notes'][:4000],hash=m['sha256'])
        require(m['sha256']==d['hash'],'Release changed. Check again.')
    require(op in ('online','local','rollback'),'Unknown update operation.')
    job=Path(tempfile.mkdtemp(prefix='build-',dir=HOME));new=job/'new'
    try:
        if op=='rollback':
            ref=load(previous);require(re.fullmatch('build-[a-z0-9_]+',ref['job']),'Invalid backup.')
            old=HOME/ref['job']/'previous'
            require((old/'Sunny-Browser.exe').is_file() and inventory(old)==ref['files'],'Backup missing or changed.')
            shutil.copytree(old,new)
        else:
            package=job/'release.zip'
            if op=='online':
                fetch('https://github.com/'+f['repo']+'/releases/download/v'+m['version']+'/SunnyOS.zip',package,LIMIT)
            else:
                path=Path(d['path']);require(path.stat().st_size<=LIMIT,'ZIP too large.');shutil.copyfile(path,package)
            require(digest(package)==d['hash'].strip().lower(),'SHA-256 mismatch. Update rejected.')
            new.mkdir();unpack(package,new);package.unlink()
            if op=='online':require(ver(new)==m['version'],'Release version mismatch.')
            require(ps(new/'Launch SunnyOS.ps1','-BuildOnly')==0 and (new/'Sunny-Browser.exe').is_file(),'Build failed. Current app retained.')
        if op=='rollback':require(inventory(new)==ref['files'],'Backup copy failed.')
        save(job/'files.json',inventory(new))
        handoff(job)
        return dict(restart=True)
    except Exception:
        shutil.rmtree(job,ignore_errors=True);raise
if __name__=='__main__':apply(Path(sys.argv[1]),Path(__file__).parent,int(sys.argv[2]))
