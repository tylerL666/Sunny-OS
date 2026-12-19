"""Only read artwork associated with a locally enumerated Steam app."""
from pathlib import Path
import re,base64
def local(root,app,hero=False):
    if not root or not re.fullmatch('[0-9]{1,10}',app):return ''
    folder=Path(root)/'appcache'/'librarycache'
    base=folder/app
    for name in (['library_hero_2x','library_hero'] if hero else ['library_600x900_2x','library_600x900','library_capsule','library_hero','header']):
        files=[folder/(app+'_'+name+'.jpg'),base/(name+'.jpg'),*base.glob('*/'+name+'.jpg')]
        for file in files:
            try:
                if not file.is_file() or not file.resolve().is_relative_to(folder.resolve()):continue
                if file.stat().st_size>5000000:continue
                data=file.read_bytes()
                if data.startswith(b'\xff\xd8\xff'):return 'data:image/jpeg;base64,'+base64.b64encode(data).decode('ascii')
            except (OSError,RuntimeError):pass
    return ''

def search(title):
    import urllib.parse,urllib.request,json
    name=str(title).strip()[:100]
    if not name:return []
    query=urllib.parse.urlencode({'term':name,'l':'english','cc':'US'})
    req=urllib.request.Request('https://store.steampowered.com/api/storesearch/?'+query,headers={'User-Agent':'SunnyOS/2.1'})
    try:
        with urllib.request.urlopen(req,timeout=6) as r:
            results=json.loads(r.read(750000))
        return [dict(title=str(i['name'])[:110],steamId=str(i['id'])) for i in results.get('items',[])[:8] if re.fullmatch('[0-9]{1,10}',str(i.get('id',''))) and i.get('name')]
    except Exception:raise ValueError('Steam search unavailable. Use a local picture instead.') from None
