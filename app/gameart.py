"""Read public game catalog artwork metadata; no image or persistent cache writes."""
import json
import html
import re
import unicodedata
from urllib.parse import urlencode, urlsplit, quote
from urllib.request import Request, urlopen
from bnet_art_catalog import ART

GOG='https://catalog.gog.com/v1/catalog'
WIKI='https://en.wikipedia.org/w/api.php'
COMMONS='https://commons.wikimedia.org/w/api.php'
HOSTS={'images.gog-statics.com','images.gog.com','upload.wikimedia.org','bnetproduct-a.akamaihd.net','images.launchbox-app.com','shared.akamai.steamstatic.com','shared.fastly.steamstatic.com','shared.steamstatic.com','cdn.akamai.steamstatic.com','cdn.cloudflare.steamstatic.com'}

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
    req=Request(uri,headers={'User-Agent':'SunnyOS/7.3.6 (personal game launcher; https://github.com/tylerL666/Sunny-OS)','Accept':'application/json'})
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

# Exact mod aliases and public artwork references; no images bundled.
TTW_PAGE='https://gamesdb.launchbox-app.com/games/images/151547-fallout-tale-of-two-wastelands'
TTW_ALIASES={'taleoftwowastelands','fallouttaleoftwowastelands','talesoftwowastelands','fallouttalesoftwowastelands','falloutttw','ttw'}

def community_mod(title):
    if norm(title) not in TTW_ALIASES:return None
    name='Fallout: Tale of Two Wastelands'
    base='https://images.launchbox-app.com/'
    return dict(
        covers=[record(name,base+'3d96bd66-aa25-4922-b437-7d19856fafe7.png','LaunchBox community',TTW_PAGE,2000,3000)],
        heroes=[record(name,base+'d675b85d-70ea-43f7-a26d-64c919ac3334.jpg','LaunchBox community',TTW_PAGE,1920,1080),
                record(name,base+'c3cb9cf0-e9be-4bbd-82a3-36984b2cb03b.png','LaunchBox community',TTW_PAGE,1920,1080)]
    )

def lookup(title,requester=request):
    title=str(title or '').strip()[:160]
    if not title or not norm(title):return dict(covers=[],heroes=[])
    curated=community_mod(title)
    if curated:return curated
    covers=[];heroes=[]
    for provider in (gog_results,wiki_results):
        try:
            c,h=provider(title,requester)
            covers.extend(c);heroes.extend(h)
        except (OSError,ValueError,TypeError,KeyError,AttributeError):
            continue
    return dict(covers=covers[:5],heroes=heroes[:5])

def concept_art(title,requester=request):
    """Find openly licensed, explicitly named HD game concept art; no fuzzy images."""
    title=str(title or '').strip()[:160]
    if not norm(title):return dict(heroes=[])
    # Require name followed directly by a concept-art descriptor (not a sequel).
    def tokens(value):
        value=unicodedata.normalize('NFKD',str(value)).casefold()
        return ' '.join(re.findall(r'[^\W_]+',value))
    game=tokens(title.replace('®','').replace('™',''))
    if not game:return dict(heroes=[])
    pattern=re.compile(r'^'+re.escape(game)+r' (?:concept art|environment concept art|key art|concept artwork)(?: |$)')
    search='"'+title.replace('"',' ').replace('\\',' ')+'" "concept art"'
    try:
        data=requester(COMMONS,dict(action='query',format='json',formatversion=2,generator='search',gsrsearch=search,
            gsrnamespace=6,gsrlimit=8,prop='imageinfo',iiprop='url|size|mime|extmetadata',iiurlwidth=2560,
            iiextmetadatafilter='LicenseShortName|Artist'))
        heroes=[]
        for page in data.get('query',{}).get('pages',[]):
            name=str(page.get('title','')).removeprefix('File:')
            if not pattern.match(tokens(name)):continue
            for img in page.get('imageinfo',[])[:1]:
                if img.get('mime') not in ('image/jpeg','image/png','image/webp'):continue
                w,h=int(img.get('thumbwidth',0)),int(img.get('thumbheight',0))
                if w<1920 or h<1080 or not 1.4<=w/h<=2.6:continue
                metadata=img.get('extmetadata',{})
                clean=lambda key:html.unescape(re.sub(r'<[^>]*>','',str(metadata.get(key,{}).get('value','')))).strip()[:180]
                license=clean('LicenseShortName')
                artist=clean('Artist')
                if not re.fullmatch(r'(?:CC BY(?:-SA)? [1-4]\.0|CC0(?: 1\.0)?|Public domain)',license,re.I):continue
                if license.upper().startswith('CC BY') and not artist:continue
                source='https://commons.wikimedia.org/wiki/File:'+quote(name.replace(' ','_'),safe='')
                item=record(title,img.get('thumburl'),'Concept art · '+license,source,w,h)
                if item:
                    item['artist']=artist
                    heroes.append(item)
        heroes.sort(key=lambda v:min(v['width']/1920,v['height']/1080),reverse=True)
        return dict(heroes=heroes[:3])
    except (OSError,ValueError,TypeError,KeyError,AttributeError):
        return dict(heroes=[])

STEAM_DETAILS='https://store.steampowered.com/api/appdetails'
def steam_screens(appid,title,requester=request):
    appid=str(appid)
    if not re.fullmatch(r'[0-9]{1,10}',appid):return dict(heroes=[])
    try:
        response=requester(STEAM_DETAILS,dict(appids=appid,l='english',cc='US'))
        entry=response.get(appid,{})
        data=entry.get('data',{})
        if not entry.get('success') or str(data.get('steam_appid'))!=appid or data.get('type')!='game':return dict(heroes=[])
        # Do not automatically surface store screenshots for games flagged for sexual content.
        if any(str(i) in ('1','3') for i in data.get('content_descriptors',{}).get('ids',[])):return dict(heroes=[])
        heroes=[]
        for screenshot in data.get('screenshots',[])[:6]:
            url=screenshot.get('path_full','')
            if not allowed(url):continue
            if not re.search(r'/apps/'+appid+r'/',urlsplit(url).path):continue
            item=record(title,url,'Steam · game screenshot','https://store.steampowered.com/app/'+appid+'/')
            if item:heroes.append(item)
            if len(heroes)>=3:break
        return dict(heroes=heroes)
    except (OSError,ValueError,TypeError,KeyError,AttributeError):return dict(heroes=[])
