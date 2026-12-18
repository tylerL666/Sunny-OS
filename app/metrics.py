"""Windows hardware samples. Each source can fail independently."""
import ctypes as ct
import os,shutil,subprocess,time,threading
from pathlib import Path
from types import SimpleNamespace
from ctypes import wintypes as wt
from functools import lru_cache

class Memory(ct.Structure):
    _fields_=[('size',wt.DWORD),('load',wt.DWORD)]+[(key,ct.c_uint64) for key in ('total','free','page','pagefree','virtual','virtualfree','extended')]

@lru_cache(1)
def kernel():
    k=ct.WinDLL('kernel32',use_last_error=True)
    k.GetSystemTimes.argtypes=[ct.POINTER(wt.FILETIME)]*3
    k.GetSystemTimes.restype=wt.BOOL
    k.GlobalMemoryStatusEx.argtypes=[ct.POINTER(Memory)]
    k.GlobalMemoryStatusEx.restype=wt.BOOL
    k.GetLogicalDrives.argtypes=[]
    k.GetLogicalDrives.restype=wt.DWORD
    k.GetDriveTypeW.argtypes=[wt.LPCWSTR]
    k.GetDriveTypeW.restype=wt.UINT
    return k

def cpu_sample():
    times=[wt.FILETIME() for _ in range(3)]
    if not kernel().GetSystemTimes(*(ct.byref(v) for v in times)):raise ct.WinError(ct.get_last_error())
    idle,system,user=[v.dwLowDateTime+(v.dwHighDateTime<<32) for v in times]
    return idle,system+user

previous=None
cpu_lock=threading.Lock()
def cpu():
    global previous
    with cpu_lock:
        if previous is None:
            previous=cpu_sample()
            time.sleep(.2)
        idle,total=cpu_sample()
        idle0,total0=previous
        previous=idle,total
        if total<=total0:return None
        return max(0,min(100,round(100*(1-(idle-idle0)/(total-total0)))))

def ram():
    m=Memory()
    m.size=ct.sizeof(m)
    if not kernel().GlobalMemoryStatusEx(ct.byref(m)):raise ct.WinError(ct.get_last_error())
    return dict(total=round(m.total/2**30,1),used=round((m.total-m.free)/2**30,1),load=m.load)

def drives():
    out=[]
    k=kernel()
    mask=k.GetLogicalDrives()
    if not mask:raise ct.WinError(ct.get_last_error())
    for i in range(26):
        path=chr(65+i)+':'+chr(92)
        if mask&(1<<i) and k.GetDriveTypeW(path)==3:
            try:
                d=shutil.disk_usage(path)
                if d.total:out.append(dict(drive=path[:2],free=round(d.free/2**30,1),total=round(d.total/2**30,1)))
            except OSError:continue
    if not out:raise ValueError('Windows did not report an accessible fixed drive.')
    return out

def parse_gpu(line):
    name,load,temp,used,total=[v.strip() for v in line.rsplit(',',4)]
    def number(n,scale=1):
        try:return round(int(n)/scale,1) if scale!=1 else int(n)
        except ValueError:return None
    item=dict(name=name,load=number(load),temp=number(temp),used=number(used,1024),total=number(total,1024))
    if item['load'] is None:raise ValueError('NVIDIA did not return a utilization reading.')
    return item

def gpu(system):
    for binary in [system/'nvidia-smi.exe',Path(os.environ.get('ProgramW6432',r'C:\Program Files'))/'NVIDIA Corporation/NVSMI/nvidia-smi.exe']:
        if binary.is_file():
            data=subprocess.check_output([str(binary),'--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total','--format=csv,noheader,nounits'],timeout=3,creationflags=subprocess.CREATE_NO_WINDOW,stderr=subprocess.DEVNULL)
            return parse_gpu(data.decode(errors='replace').strip().splitlines()[0])
    raise ValueError('nvidia-smi.exe was not found in the NVIDIA or Windows system folders.')

def collect(system,name):
    result=dict(windows=True,name=name,drives=[],issues=[])
    for key,reader in [('cpu',cpu),('ram',ram),('drives',drives),('gpu',lambda:gpu(system))]:
        try: result[key]=reader()
        except Exception as exc:
            result['issues'].append(key.upper()+' · '+(str(exc) or type(exc).__name__)[:160])
    return result
