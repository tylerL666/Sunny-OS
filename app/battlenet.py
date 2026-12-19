"""Discover installed Call of Duty titles from Battle.net uninstall records."""
import re
from pathlib import Path

# Product IDs used by the Battle.net launcher (not Steam app IDs).
PRODUCTS = {
    'zeus': 'Call of Duty: Black Ops Cold War',
    'odin': 'Call of Duty: Modern Warfare',
    'vipr': 'Call of Duty: Black Ops 4',
    'lazr': 'Call of Duty: Modern Warfare 2 Campaign Remastered',
    'fore': 'Call of Duty: Vanguard',
    'auks': 'Call of Duty / Warzone',
    'nina': 'Call of Duty: Modern Warfare II',
    'pnta': 'Call of Duty: Modern Warfare III',
    'btlr': 'Call of Duty: Black Ops 6',
}
def discover(records):
    seen = set()
    for record in records:
        name = str(record.get('DisplayName', '')).strip()
        uninstall = str(record.get('UninstallString', ''))
        # The game publisher alone isn't enough: Steam sells COD too.
        if not re.search(r'(?:battle\.net|blizzard uninstaller\.exe)', uninstall, re.I):
            continue
        match = re.search(r'--(?:uid|product)(?:=|\s+)"?([a-z0-9]+)(?=["\s]|$)', uninstall, re.I)
        code = match.group(1).lower() if match else ''
        if code not in PRODUCTS:
            # Some uninstall records lack a product argument. Match exact title only.
            code = next((k for k,v in PRODUCTS.items() if name.casefold() == v.casefold()), '')
            if not code and name.casefold() in ('call of duty', 'call of duty: warzone'):
                code = 'auks'
        if code not in PRODUCTS or code in seen:
            continue
        location = str(record.get('InstallLocation', '')).strip().strip('"')
        path = Path(location) if location else None
        if path is None or not path.is_absolute() or not path.is_dir():
            # A valid game icon/executable can supply a missing InstallLocation.
            icon = re.sub(r',-?\d+$', '', str(record.get('DisplayIcon', ''))).strip().strip('"')
            iconpath = Path(icon) if icon else None
            if (iconpath is None or not iconpath.is_absolute() or not iconpath.is_file()
                    or iconpath.name.lower() in ('battle.net.exe', 'blizzard uninstaller.exe', 'agent.exe')):
                continue
        seen.add(code)
        yield 'Battle.net', PRODUCTS[code], 'battlenet://' + code.upper()

def registry_records(reg):
    base = r'SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall'
    for hive in (reg.HKEY_LOCAL_MACHINE, reg.HKEY_CURRENT_USER):
        for view in (reg.KEY_WOW64_32KEY, reg.KEY_WOW64_64KEY):
            try:
                with reg.OpenKey(hive, base, 0, reg.KEY_READ | view) as root:
                    for i in range(min(reg.QueryInfoKey(root)[0], 20000)):
                        try:
                            with reg.OpenKey(root, reg.EnumKey(root, i)) as sub:
                                record = {}
                                for field in ('DisplayName', 'InstallLocation', 'UninstallString', 'DisplayIcon'):
                                    try:
                                        record[field] = reg.QueryValueEx(sub, field)[0]
                                    except OSError:
                                        pass
                                yield record
                        except OSError:
                            continue
            except OSError:
                continue
