"""Read public game catalog artwork metadata; no image or persistent cache writes."""
import json
import re
import unicodedata
from urllib.parse import urlencode, urlsplit, quote
from urllib.request import Request, urlopen
from bnet_art_catalog import ART

GOG='https://catalog.gog.com/v1/catalog'
WIKI='https://en.wikipedia.org/w/api.php'
HOSTS={'images.gog-statics.com','images.gog.com','upload.wikimedia.org','bnetproduct-a.akamaihd.net'}

def allowed(url):
    try:
        u=urlsplit(url)
        return u.scheme=='https' and u.hostname in HOSTS and not u.username and not u.password and u.port in (None,443) and len(url)<=2048
    except (TypeError,ValueError):
        return False

def norm(title):
    title=unicodedata.normalize('NFKD',str(title).replace('®','').replace('™','')).casefold()
    title=re.sub(r'\s*\((?:\d{4}\s+)?(?:video game|computer game|game)\)\s*$','',title)
    title=re.sub(r'\bgoty\b','game of the year',title)
    return ''.join(c for c in title if c.isalnum())

def record(title,url,source,page='',width=0,height=0):
    if not isinstance(url,str):
        return None
    if url.startswith('//'):url='https:'+url
    if not allowed(url):return None
    return dict(title=str(title)[:150],url=url,source=source,page=page,width=width,height=height)

def official(uri,title):
    if not uri.startswith('battlenet://'):return {}
    code=uri.split('://',1)[1]
    art=ART.get(code,{})
    return {kind:record(title,url,'Battle.net',url) for kind,url in art.items() if allowed(url)}

def request(endpoint,params):
    uri=endpoint+'?'+urlencode(params)
    req=Request(uri,headers={'User-Agent':'SunnyOS/7.3.5 (personal game launcher; https://github.com/tylerL666/Sunny-OS)','Accept':'application/json'})
    with urlopen(req,timeout=4) as r:
        raw=r.read(1000001)
    if len(raw)>1000000:raise ValueError('catalog response too large')
    return json.loads(raw)

def gog_results(title,requester=request):
    data=requester(GOG,dict(query='like:'+title,limit=24,locale='en-US',countryCode='US',currencyCode='USD',productType='in:game,pack'))
    covers=[];heroes=[]
    for game in data.get('products',[]):
        if not isinstance(game,dict) or norm(game.get('title',''))!=norm(title):continue
        if game.get('productType') not in (None,'game','pack'):continue
        slug=str(game.get('slug',''))
        page='https://www.gog.com/en/game/'+slug if re.fullmatch(r'[a-z0-9_-]+',slug) else 'https://www.gog.com/'
        cover=record(title,game.get('coverVertical'),'GOG',page)
        if cover:covers.append(cover)
        for field in ('galaxyBackgroundImage','coverHorizontal'):
            hero=record(title,game.get(field),'GOG',page)
            if hero and hero not in heroes:heroes.append(hero)
    return covers[:3],heroes[:3]

def wiki_results(title,requester=request):
    data=requester(WIKI,dict(action='query',format='json',formatversion=2,generator='search',gsrsearch=title+' video game',gsrnamespace=0,gsrlimit=8,
                            prop='pageimages|pageprops|pageterms',wbptterms='description',piprop='thumbnail|name',pilicense='any',pithumbsize=900,pilimit=8,redirects=1))
    covers=[];heroes=[]
    for game in data.get('query',{}).get('pages',[]):
        if not isinstance(game,dict) or norm(game.get('title',''))!=norm(title):continue
        if 'disambiguation' in game.get('pageprops',{}):continue
        description=' '.join(game.get('terms',{}).get('description',[])).lower()
        if not re.search(r'video game|computer game|game mod|video-game',description+' '+str(game.get('title','')).lower()):continue
        filename=str(game.get('pageimage',''))
        if re.search(r'logo|icon|screenshot|flag|map\b',filename,re.I):continue
        thumb=game.get('thumbnail',{})
        try:w,h=int(thumb.get('width',0)),int(thumb.get('height',0))
        except (TypeError,ValueError):continue
        if w<180 or h<220:continue
        page='https://en.wikipedia.org/wiki/File:'+quote(filename.replace(' ','_'),safe='') if filename else 'https://en.wikipedia.org/wiki/'+quote(game['title'].replace(' ','_'),safe='')
        item=record(title,thumb.get('source'),'Wikipedia',page,w,h)
        if not item:continue
        if w/h<=1.35:covers.append(item)
        elif re.search(r'cover|key.?art|box.?art|promotional',filename,re.I):
            if w>=640 and w/h>=1.4:heroes.append(item)
            else:covers.append(item)
    return covers[:2],heroes[:2]

def lookup(title,requester=request):
    title=str(title or '').strip()[:160]
    if not title or not norm(title):return dict(covers=[],heroes=[])
    covers=[];heroes=[]
    for provider in (gog_results,wiki_results):
        try:
            c,h=provider(title,requester)
            covers.extend(c);heroes.extend(h)
        except (OSError,ValueError,TypeError,KeyError,AttributeError):
            continue
    return dict(covers=covers[:5],heroes=heroes[:5])
