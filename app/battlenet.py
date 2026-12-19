"""Read-only Battle.net installation discovery and native client launch."""
import os
import re
import subprocess
import time
from pathlib import Path

# Public launcher codes; registry aliases below are Battle.net's internal IDs.
PRODUCTS = {
    'ZEUS': 'Call of Duty: Black Ops Cold War', 'ODIN': 'Call of Duty: Modern Warfare',
    'VIPR': 'Call of Duty: Black Ops 4', 'LAZR': 'Call of Duty: Modern Warfare 2 Campaign Remastered',
    'FORE': 'Call of Duty: Vanguard', 'AUKS': 'Call of Duty / Warzone',
    'NINA': 'Call of Duty: Modern Warfare II', 'PNTA': 'Call of Duty: Modern Warfare III',
    'BTLR': 'Call of Duty: Black Ops 6', 'WoW': 'World of Warcraft', 'WoWC': 'World of Warcraft Classic',
    'D3': 'Diablo III', 'Fen': 'Diablo IV', 'OSI': 'Diablo II: Resurrected',
    'ANBS': 'Diablo Immortal', 'D1': 'Diablo', 'Pro': 'Overwatch',
    'WTCG': 'Hearthstone', 'Hero': 'Heroes of the Storm', 'S1': 'StarCraft',
    'S2': 'StarCraft II', 'W3': 'Warcraft III: Reforged',
    'W1': 'Warcraft: Orcs & Humans', 'W2': 'Warcraft II: Battle.net Edition',
    'W1R': 'Warcraft: Remastered', 'W2R': 'Warcraft II: Remastered',
    'GRY': 'Warcraft Rumble', 'RTRO': 'Blizzard Arcade Collection',
    'WLBY': 'Crash Bandicoot 4', 'ARIS': 'DOOM: The Dark Ages',
    'SCOR': 'Sea of Thieves', 'ARK': 'The Outer Worlds 2',
    'LBRA': "Tony Hawk's Pro Skater 3 + 4", 'AQUA': 'Avowed',
}
ALIASES = {code.lower():code for code in PRODUCTS}
ALIASES.update(diablo3='D3', hs_beta='WTCG', heroes='Hero', prometheus='Pro',
               viper='VIPR', lazarus='LAZR', gryphon='GRY', scorpio='SCOR',
               arkansas='ARK', libra='LBRA', pinta='PNTA', wow_classic='WoWC',
               wow_classic_era='WoWC', wow_classic_titan='WoWC')
NON_GAMES = {'agent','bna','battle.net','battlenet','bnet','blizzard','battle.net launcher'}
CODE = re.compile(r'[A-Za-z0-9_]{1,32}\Z')

def product_code(value):
    value = str(value or '')
    return ALIASES.get(value.lower(), value.upper() if CODE.fullmatch(value) and value.lower() not in NON_GAMES else '')

def canonical_title(code, name):
    title = str(name or '').strip().replace('®','').replace('™','')
    return PRODUCTS.get(code, title)

def install_dir(record):
    raw = str(record.get('InstallLocation', '')).strip().strip('"')
    path = Path(raw) if raw else None
    if path is not None and path.is_absolute() and path.is_dir():
        return path
    icon = re.sub(r',-?\d+$', '', str(record.get('DisplayIcon', ''))).strip().strip('"')
    p = Path(icon) if icon else None
    if p is not None and p.is_absolute() and p.is_file() and p.name.lower() not in ('battle.net.exe','battle.net launcher.exe','agent.exe','blizzard uninstaller.exe'):
        return p.parent
    return None

def registry_game(record):
    name = str(record.get('DisplayName', '')).strip()
    uninstall = str(record.get('UninstallString', ''))
    if not name or name.lower() in NON_GAMES or not re.search(r'battle\.net|blizzard uninstaller\.exe', uninstall, re.I):
        return None
    match = re.search(r'--(?:uid|product)(?:=|\s+)"?([a-z0-9_.-]+)(?=["\s]|$)', uninstall, re.I)
    code = product_code(match.group(1)) if match else ''
    if not code and not match:
        normalized = name.replace('®','').replace('™','').casefold()
        code = next((k for k,v in PRODUCTS.items() if v.casefold() == normalized), '')
        if normalized in ('call of duty','call of duty: warzone'):
            code = 'AUKS'
    path = install_dir(record)
    if not code or path is None:
        return None
    return code,canonical_title(code,name),path

# Minimal bounded protobuf wire reader for Agent/product.db. Only public field
# numbers for product code, UID, installation path and installed state are read.
def varint(data, pos):
    value = 0
    for shift in range(0,70,7):
        if pos >= len(data):
            raise ValueError('truncated varint')
        b = data[pos]; pos += 1
        value |= (b & 127) << shift
        if not b & 128:
            return value,pos
    raise ValueError('invalid varint')

def fields(data):
    pos = 0
    while pos < len(data):
        key,pos = varint(data,pos)
        number,wire = key >> 3,key & 7
        if not number:
            raise ValueError('invalid field')
        if wire == 0:
            value,pos = varint(data,pos)
        elif wire in (1,2,5):
            if wire == 2:
                size,pos = varint(data,pos)
            else:
                size = 8 if wire == 1 else 4
            if size > len(data)-pos:
                raise ValueError('truncated field')
            value = data[pos:pos+size];pos += size
        else:
            raise ValueError('unsupported protobuf wire type')
        yield number,wire,value

def value(data, number, wire=2, default=b''):
    return next((v for n,w,v in fields(data) if n == number and w == wire),default)

def database_games(path):
    try:
        with path.open('rb') as f:
            data = f.read(8*1024*1024+1)
        if len(data)>8*1024*1024:
            return
        for n,w,entry in fields(data):
            if n != 1 or w != 2:
                continue
            try:
                uid = value(entry,1).decode('utf8')
                product = value(entry,2).decode('utf8')
                if uid.lower() in NON_GAMES or product.lower() in NON_GAMES:
                    continue
                # UID is useful for old titles, product code for new ones.
                code = ALIASES.get(uid.lower()) or product_code(product or uid)
                settings = value(entry,3)
                raw = value(settings,1).decode('utf8')
                cached = value(value(entry,4),1)
                installed = value(cached,1,0,0)
                playable = value(cached,2,0,0)
                if not (installed or playable) or not code or not raw:
                    continue
                folder = Path(raw)
                if not folder.is_absolute() or not folder.is_dir() or folder.name.lower() in NON_GAMES:
                    continue
                # Unknown products are admitted only when the installation
                # looks like a game, not an updater/component record.
                if code not in PRODUCTS and not ((folder/'.build.info').is_file() or any(folder.glob('*.exe'))):
                    continue
                yield code,canonical_title(code,folder.name),folder
            except (ValueError,UnicodeError,OSError):
                continue
    except (OSError,ValueError):
        return

def discover(records, database=None):
    games = {}
    if database is not None:
        for code,title,path in database_games(database):
            games[code] = title,path
    for record in records:
        game = registry_game(record)
        if game:
            code,title,path = game
            games[code] = title,path
    for code,(title,path) in games.items():
        # Preserve existing COD artwork/favorite identities.
        yield 'Battle.net',title,'battlenet://'+code

def registry_records(reg):
    base = r'SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall'
    for hive in (reg.HKEY_LOCAL_MACHINE,reg.HKEY_CURRENT_USER):
        for view in (reg.KEY_WOW64_32KEY,reg.KEY_WOW64_64KEY):
            try:
                with reg.OpenKey(hive,base,0,reg.KEY_READ|view) as root:
                    for i in range(min(reg.QueryInfoKey(root)[0],20000)):
                        try:
                            with reg.OpenKey(root,reg.EnumKey(root,i)) as sub:
                                record = {}
                                for field in ('DisplayName','InstallLocation','UninstallString','DisplayIcon'):
                                    try:
                                        record[field] = reg.QueryValueEx(sub,field)[0]
                                    except OSError:
                                        pass
                                yield record
                        except OSError:
                            continue
            except OSError:
                continue

def client_path(records, environ=os.environ):
    folders=[]
    for record in records:
        if str(record.get('DisplayName','')).strip().lower() == 'battle.net' or re.search(r'--uid="?battle\.net(?=["\s]|$)',str(record.get('UninstallString','')),re.I):
            p=install_dir(record)
            if p is not None:
                folders.append(p)
            # DisplayIcon often points to the actual client if InstallLocation is missing.
            icon=re.sub(r',-?\d+$','',str(record.get('DisplayIcon',''))).strip().strip('"')
            if icon and Path(icon).is_absolute() and Path(icon).name.lower()=='battle.net.exe':
                folders.append(Path(icon).parent)
    for var in ('ProgramFiles(x86)','ProgramFiles','LOCALAPPDATA'):
        if environ.get(var):
            folders.append(Path(environ[var])/'Battle.net')
    for folder in folders:
        for name in ('Battle.net.exe','Battle.net Launcher.exe'):
            candidate=folder/name
            if candidate.is_absolute() and candidate.is_file():
                return candidate
    raise ValueError('Battle.net desktop client not found. Open or reinstall Battle.net, then refresh.')

def running_clients():
    try:
        tool=Path(os.environ.get('SystemRoot',r'C:\Windows'))/'System32/tasklist.exe'
        result=subprocess.run([str(tool),'/FI','IMAGENAME eq Battle.net.exe','/FO','CSV','/NH'],
                              capture_output=True,text=True,timeout=4,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        return sum(line.lower().startswith('"battle.net.exe"') for line in result.stdout.splitlines())
    except (OSError,subprocess.SubprocessError):
        return 0

def launch(code, client, *, count=running_clients, sleep=time.sleep, start=subprocess.Popen, now=time.monotonic):
    if not CODE.fullmatch(code) or code.lower() in NON_GAMES:
        raise ValueError('Invalid Battle.net product.')
    if not client.is_file() or client.name.lower() not in ('battle.net.exe','battle.net launcher.exe'):
        raise ValueError('Battle.net client is unavailable.')
    if not count():
        start([str(client)],cwd=str(client.parent),shell=False,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        # Let the UI initialize before delivering the game command. Keep a
        # fixed upper bound; login, repair and update prompts remain native.
        deadline=now()+22
        while now()<deadline:
            if count()>=3:
                break
            sleep(1)
        sleep(5)
    # Preserve Blizzard's exact quoted argument syntax on Windows, no shell.
    command=subprocess.list2cmdline([str(client)])+' --exec="launch '+code+'"'
    start(command,executable=str(client),cwd=str(client.parent),shell=False,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    return dict(ok=True,requested=True)
