"""Sunny OS • local Windows dashboard. GPL v3. No elevation required."""
import ctypes as ct
import json, os, re, secrets, shutil, subprocess, sys, threading, time, webbrowser

from pathlib import Path
import frost,covers,hashlib,battlenet,steamtime,gameart

ROOT=Path(__file__).resolve().parent
WIN=os.name=='nt'
HOST='127.0.0.1:49712'
KEY=secrets.token_hex(32)
LOCK=threading.Lock()
BATTLE_LOCK=threading.Lock()
ROUTES={}
CACHE={}
last=None
if WIN:
    import winreg
    system=ct.create_unicode_buffer(1024)
    ct.windll.kernel32.GetSystemDirectoryW(system,len(system))
    SYS=Path(system.value)
    def reg(hive,key,name):
        try:
            with winreg.OpenKey(hive,key) as k: return winreg.QueryValueEx(k,name)[0]
        except OSError:return ''
    cpu_name=reg(winreg.HKEY_LOCAL_MACHINE,r'HARDWARE\DESCRIPTION\System\CentralProcessor\0','ProcessorNameString')
else: cpu_name=''

import metrics
def telemetry():
    if not WIN:return dict(windows=False,drives=[])
    return metrics.collect(SYS,cpu_name)

def steam(root):
    paths={root}
    try:
        data=(root/'steamapps/libraryfolders.vdf').read_text(encoding='utf8',errors='replace')
        for p in re.findall(r'"path"\s+"([^"]+)"',data):
            lib=Path(p.replace(chr(92)*2,chr(92)))
            if lib.is_absolute() and not str(lib).startswith(chr(92)*2):paths.add(lib)
    except OSError:pass
    for lib in paths:
        for f in (lib/'steamapps').glob('appmanifest_*.acf'):
            try:
                fields=dict(re.findall(r'"(appid|name|installdir)"\s+"([^"]+)"',f.read_text(encoding='utf8',errors='replace')))
                ident=fields['appid']
                if re.fullmatch('[0-9]{1,10}',ident) and ident!='228980' and (lib/'steamapps/common'/fields['installdir']).is_dir():
                    yield 'Steam',fields['name'],'steam://rungameid/'+ident
            except (OSError,KeyError):pass

def epic(root):
    for f in root.glob('*.item'):
        try:
            d=json.loads(f.read_text(encoding='utf-8-sig'))
            app=d['AppName']
            if d.get('bIsIncompleteInstall') or not d.get('LaunchExecutable') or not re.fullmatch('[A-Za-z0-9_.-]+',app):continue
            if Path(d['InstallLocation']).is_dir():
                yield 'Epic',d['DisplayName'],'com.epicgames.launcher://apps/'+app+'?action=launch&silent=true'
        except (OSError,ValueError,KeyError,TypeError):pass

def games():
    if not WIN:return []
    found=[]
    root=reg(winreg.HKEY_CURRENT_USER,r'Software\Valve\Steam','SteamPath')
    minutes={}
    if root:
        found.extend(steam(Path(root)))
        active_user=reg(winreg.HKEY_CURRENT_USER,r'Software\Valve\Steam\ActiveProcess','ActiveUser')
        minutes=steamtime.playtimes(Path(root),active_user)
    found.extend(battlenet.discover(battlenet.registry_records(winreg),Path(os.environ['ProgramData'])/'Battle.net/Agent/product.db'))
    found.extend(epic(Path(os.environ['ProgramData'])/'Epic/EpicGamesLauncher/Data/Manifests'))
    routes={}
    result=[]
    for source,name,uri in sorted(set(found),key=lambda x:x[1].lower()):
        key=secrets.token_hex(12)
        routes[key]=uri
        result.append(dict(id=key,title=name,source=source,artId=hashlib.sha256(uri.encode()).hexdigest(),steamId=uri.split("/")[-1] if source=="Steam" else ""))
        if source=="Battle.net":result[-1]["publisherArt"]=gameart.official(uri,name)
        if source=="Steam":result[-1]["playMinutes"]=minutes.get(uri.split("/")[-1])
        elif uri=="battlenet://ZEUS":result[-1]["steamId"]="1985810"  # artwork only, launch stays Battle.net
    ROUTES.update(routes)
    return result

def action(key,data):
    if key=='cover':
        uri=ROUTES.get(data.get('id'),'')
        if not uri.startswith('steam://rungameid/'):return dict(art='')
        root=reg(winreg.HKEY_CURRENT_USER,r'Software\Valve\Steam','SteamPath')
        return dict(art=covers.local(root,uri.split('/')[-1],hero=data.get('kind')=='hero'))
    if key=='artsearch':return dict(items=covers.search(data.get('query','')))
    if key=='artfallback':
        if data.get('kind')=='screenshots':return gameart.steam_screens(data.get('steamId',''),data.get('title',''))
        return gameart.concept_art(data.get('title','')) if data.get('kind')=='concept' else gameart.lookup(data.get('title',''))
    if key=='stats':return telemetry()
    if key=='games':return dict(games=games())
    if key in ('scan','apply'):
        with LOCK:
            if key=='apply' and not data:raise ValueError('Check at least one zone.')
            return frost.run(None if key=='scan' else data)
    if not WIN:raise ValueError('This control runs on your Windows PC.')

    if key=='launch':
        ident=data.get('id')
        uri=ROUTES.get(ident)
        if not uri:raise ValueError('Refresh the library first.')
        if uri.startswith('battlenet://'):
            with BATTLE_LOCK:
                return battlenet.launch(uri.split('://',1)[1],battlenet.client_path(battlenet.registry_records(winreg)))
        os.startfile(uri)
    elif key=='media':
        code={'prev':177,'play':179,'next':176,'up':175,'down':174,'mute':173}[data['key']]
        ct.windll.user32.keybd_event(code,0,1,0)
        ct.windll.user32.keybd_event(code,0,3,0)
    elif key=='storage':os.startfile('ms-settings:storagesense')
    elif key=='drive':
        drive=data.get('drive','')
        if not re.fullmatch('[A-Z]:',drive) or ct.windll.kernel32.GetDriveTypeW(drive+'\\')!=3:raise ValueError('Drive unavailable.')
        os.startfile(drive+'\\')
    else:raise ValueError('Unknown command.')
    return dict(ok=True)




