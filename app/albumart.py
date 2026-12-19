"""Local artwork index, bounded JPEG cache and corroborated artist-name lookup."""
import base64,contextlib,json,os,re,secrets,sqlite3,threading,time,unicodedata,urllib.parse,urllib.request
from pathlib import Path
from collections import OrderedDict
from concurrent.futures import Future, ThreadPoolExecutor, as_completed
DB=Path(os.environ.get('LOCALAPPDATA',Path.home()))/'SunnyOS'/'Rei'/'AlbumArt.sqlite3'
OPTIONS={}
GUARD=threading.Lock()
LAST_MB=0
RECENT=[]
RAM_COVERS=OrderedDict()
RAM_LIMIT=12*1024**2
RAM_COUNT=4
INFLIGHT={}
CACHE_GUARD=threading.Lock()
ALT_POOL=ThreadPoolExecutor(max_workers=3,thread_name_prefix='art-catalog')
ALT_SLOTS=threading.BoundedSemaphore(3)
ALT_RATE=[]

def valid(ok,why):
    if not ok:raise ValueError(why)
def clean(s):
    return ' '.join(str(s or '').strip().split())[:180]
def norm(s):
    return ''.join(c for c in unicodedata.normalize('NFKD',clean(s)).casefold() if c.isalnum())
def artist(s):
    return re.sub(r'\s*[-–—]\s*Topic$|\s*VEVO$','',clean(s),flags=re.I).strip()
def key(s):
    return norm(artist(s).replace('$','s').replace('&',' and '))
def track_text(s):
    return re.sub(r'\s*[\[(](?:(?:official |hd )*(?:audio|music video|video|lyric video|lyrics|visualizer)|(?:feat\.?|ft\.?)\s+[^\])]+)[\])]','',clean(s),flags=re.I).strip()
def title(s):return norm(track_text(s))
def album(s):
    return norm(re.sub(r'\s+[-–]\s+(?:single|ep)$','',clean(s),flags=re.I))
@contextlib.contextmanager
def db():
    DB.parent.mkdir(parents=True,exist_ok=True)
    con=sqlite3.connect(DB,timeout=2)
    try:
        with con:
            con.executescript("""
            CREATE TABLE IF NOT EXISTS names(id TEXT PRIMARY KEY, label TEXT, target TEXT);
            CREATE TABLE IF NOT EXISTS memo(id TEXT PRIMARY KEY, until REAL, body TEXT);
            CREATE TABLE IF NOT EXISTS covers(id TEXT PRIMARY KEY, artist TEXT, album TEXT, data BLOB, used REAL);
            CREATE TABLE IF NOT EXISTS prefs(id TEXT PRIMARY KEY, value INTEGER);
            """)
            # Retire the generated on-disk cover cache, preserving aliases,
            # preferences and small catalog metadata.
            migrated=not con.execute("SELECT 1 FROM prefs WHERE id='ram_covers_v1'").fetchone()
            if migrated:
                con.execute('DELETE FROM covers')
                con.execute("INSERT OR REPLACE INTO prefs VALUES('ram_covers_v1',1)")
        if migrated:
            try:con.execute('VACUUM')
            except sqlite3.Error:pass
        with con:
            yield con
    finally:con.close()
def memo(k):
    with db() as c:
        row=c.execute('SELECT body FROM memo WHERE id=? AND until>?',(k,time.time())).fetchone()
    return json.loads(row[0]) if row else None
def remember(k,x,ttl):
    with db() as c:
        c.execute('DELETE FROM memo WHERE until<=?',(time.time(),))
        c.execute('INSERT OR REPLACE INTO memo VALUES(?,?,?)',(k,time.time()+ttl,json.dumps(x,ensure_ascii=False)))
        c.execute('DELETE FROM memo WHERE id IN (SELECT id FROM memo ORDER BY until DESC LIMIT -1 OFFSET 600)')
def options():
    with db() as c:
        rows=c.execute('SELECT label,target FROM names ORDER BY label').fetchall()
        setting=c.execute("SELECT value FROM prefs WHERE id='mb'").fetchone()
        with CACHE_GUARD:
            n,size=len(RAM_COVERS),sum(len(v[2]) for v in RAM_COVERS.values())
    return dict(names=rows,mb=not setting or bool(setting[0]),count=n,mbUsed=round(size/1048576,1),cacheMode='memory')
def aliases(s,settings):
    original=artist(s)
    names=[original]
    # Catalog search engines can struggle with currency-symbol stylization,
    # even when their returned artist name matches it exactly.
    if '$' in original:
        plain=original.replace('$','s')
        if plain!=original:names.insert(0,plain)
    for source,target in settings['names']+[('Lady Antebellum','Lady A')]:
        if key(source)==key(original):names.insert(0,target)
        if key(target)==key(original):names.append(source)
    return list(dict.fromkeys(names))
def fetch(url,deadline,limit):
    remaining=deadline-time.monotonic()
    if remaining<.25:raise TimeoutError()
    req=urllib.request.Request(url,headers={'User-Agent':'SunnyOS-Desktop/7.0.0 (personal Windows music player)'})
    with urllib.request.urlopen(req,timeout=min(5,remaining)) as res:
        valid(res.url.startswith('https://'),'Insecure redirect')
        data=res.read(limit+1)
    valid(len(data)<=limit,'Response too large')
    return data
def variants(name,deadline):
    global LAST_MB
    if len(key(name))<3:return []
    k='mb:'+key(name)
    old=memo(k)
    if old is not None:return old
    with GUARD:
        if time.monotonic()-LAST_MB<1.1:return []
        LAST_MB=time.monotonic()
    q=urllib.parse.urlencode(dict(query='"'+re.sub(r'["\\]',' ',name)+'"',fmt='json',limit=12))
    rows=json.loads(fetch('https://musicbrainz.org/ws/2/artist/?'+q,deadline,800000)).get('artists',[])
    matches=[]
    for r in rows:
        names=[clean(r.get('name'))]+[clean(a.get('name')) for a in r.get('aliases',[]) if a.get('type') in (None,'Artist name')]
        if key(name) in {key(v) for v in names} and int(r.get('score',0))>=90:
            matches.append([v for v in names if len(key(v))>=3])
    # Never silently merge different artists that share an alias.
    result=list(dict.fromkeys(matches[0]))[:12] if len(matches)==1 else []
    remember(k,result,604800 if result else 86400)
    return result
def trusted(url):
    u=urllib.parse.urlsplit(url)
    return u.scheme=='https' and (u.hostname or '').endswith('.mzstatic.com') and not u.username and not u.password and not u.port
def search(who,term,entity,deadline):
    q=urllib.parse.urlencode(dict(entity=entity,term=clean(who+' '+term),limit=40))
    cached=memo('catalog-v2:'+q)
    if cached is not None:return cached
    with GUARD:
        now=time.monotonic()
        RECENT[:]=[stamp for stamp in RECENT if now-stamp<60]
        valid(len(RECENT)<18,'Catalog busy. Retry in a minute.')
        RECENT.append(now)
    raw=json.loads(fetch('https://itunes.apple.com/search?'+q,deadline,1200000))
    items=[]
    for r in raw.get('results',[]):
        url=r.get('artworkUrl100') or ''
        if not trusted(url):continue
        items.append(dict(artist=clean(r.get('artistName')),album=clean(r.get('collectionName')),title=clean(r.get('trackName')),url=url))
    remember('catalog-v2:'+q,items,43200 if items else 120)
    return items
def credits(s):
    return sorted(key(x) for x in re.split(r'\s*(?:&|,|\band\b|\bfeat\.?|\bft\.?|\bfeaturing\b)\s*',s,flags=re.I) if key(x))
def choices(who,track,release,manual,deadline,settings):
    names=aliases(who,settings)
    track=track_text(track)
    if not manual:
        lead=re.split(r'\s+(?:feat\.?|ft\.?|featuring)\s+',artist(who),flags=re.I)[0]
        if lead!=artist(who) and album(release):names+=aliases(lead,settings)
    results=[];seen=set();issues=[];fallback=[]
    def gather(name,term,entity):
        try:rows=search(name,term,entity,deadline)
        except Exception as ex:
            issues.append(str(ex) if isinstance(ex,ValueError) else 'Catalog unavailable');return
        accepted={key(a) for a in names}
        for row in rows:
            if row['url'] in seen:continue
            if not manual:
                if key(row['artist']) not in accepted and not any(credits(row['artist'])==credits(a) for a in names):continue
                if entity=='song' and title(row['title'])!=title(track):continue
                if album(release) and album(row['album'])!=album(release):
                    if entity=='song':fallback.append(dict(row,via='song'))
                    continue
                if entity=='album' and not album(release):continue
            seen.add(row['url']);results.append(dict(row,via=entity))
    for index,name in enumerate(list(dict.fromkeys(names))[:2]):
        # Match title and artist, then check the release. If the first
        # artist-token search fails, try the title alone before spending
        # time on more aliases. Matching still requires the known artist.
        if not manual or track:gather(name,track,'song')
        if index==0 and not results and not manual and title(track) and time.monotonic()<deadline-1:
            gather('',track,'song')
        if not results and (manual or album(release)):gather(name,release,'album')
        if results:break
    if settings['mb'] and (not results or manual):
        try:extra=variants(artist(who),deadline)
        except Exception:extra=[]
        old=set(names);names.extend(n for n in extra if n not in old)
        for name in list(dict.fromkeys(names))[:5]:
            if name in old and (not extra or manual):continue
            if not manual or track:gather(name,track,'song')
            if (manual or album(release)) and (manual or not results):gather(name,release,'album')
            if results and not manual:break
            if len(results)>=48 or time.monotonic()>=deadline-1:break
    if not results and not manual and fallback:
        # Some players report a generic album name or altered spelling.
        # Accept a track-exact, artist-exact fallback only if its release is unambiguous.
        by_album={album(r['album']) for r in fallback if album(r['album'])}
        if len(by_album)==1:results=list({r['url']:r for r in fallback if album(r['album']) in by_album}.values())
    if issues and not results:raise ValueError(issues[0])
    return results,list(dict.fromkeys(names))
def encoded(data,via,who,release):
    return dict(url='data:image/jpeg;base64,'+base64.b64encode(data).decode('ascii'),via=via,match=who,release=release)
def jpeg_dimensions(data):
    # Read the encoded dimensions rather than trusting the CDN's requested size.
    if data[:2]!=b'\xff\xd8':return (0,0)
    i=2
    while i+3<len(data):
        if data[i]!=255:return (0,0)
        while i<len(data) and data[i]==255:i+=1
        if i>=len(data):break
        marker=data[i];i+=1
        if marker in (0xd9,0xda):break
        if marker==1 or 0xd0<=marker<=0xd7:continue
        if i+2>len(data):break
        length=int.from_bytes(data[i:i+2],'big')
        if length<2 or i+length>len(data):break
        if marker in (0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf) and length>=7:
            return (int.from_bytes(data[i+5:i+7],'big'),int.from_bytes(data[i+3:i+5],'big'))
        i+=length
    return (0,0)
def download(row,deadline):
    valid(trusted(row['url']),'Invalid artwork source')
    u=urllib.parse.urlsplit(row['url'])
    best=None;quality=0
    for size in (1600,1200,800,600):
        path=re.sub(r'/\d+x\d+[^/]*\.(?:jpg|png)$',f'/{size}x{size}bb.jpg',u.path)
        if path==u.path:continue
        try:
            data=fetch(u._replace(path=path).geturl(),deadline,4000000)
            w,h=jpeg_dimensions(data)
            q=min(w,h)
            if max(w,h)<=4096 and q>quality:
                best=data;quality=q
                if quality>=1200:return best
        except Exception:pass
        if time.monotonic()>=deadline-.25:break
    return best if quality>=320 else None
# Alternate catalogs use only public metadata and approved image hosts.
def https_host(url,allowed):
    try:
        u=urllib.parse.urlsplit(url)
        return u.scheme=='https' and not u.username and not u.password and u.port is None and allowed(u.hostname or '')
    except ValueError:return False
def archive_host(host):
    return host=='coverartarchive.org' or host=='archive.org' or host.endswith('.archive.org')
def deezer_host(host):
    return host=='api.deezer.com' or host.endswith('.dzcdn.net')
def scoped_fetch(url,deadline,limit,allowed):
    valid(https_host(url,allowed),'Untrusted provider URL')
    class Redirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,req,fp,code,msg,headers,newurl):
            u=urllib.parse.urlsplit(newurl)
            if u.scheme=='http' and allowed(u.hostname or ''):
                newurl=u._replace(scheme='https').geturl()
            valid(https_host(newurl,allowed),'Untrusted provider redirect')
            return super().redirect_request(req,fp,code,msg,headers,newurl)
    remaining=deadline-time.monotonic()
    if remaining<.25:raise TimeoutError()
    request=urllib.request.Request(url,headers={'User-Agent':'SunnyOS/7.0.5 (https://github.com/tylerL666/Sunny-OS)'})
    with urllib.request.build_opener(Redirect()).open(request,timeout=min(5,remaining)) as res:
        valid(https_host(res.url,allowed),'Untrusted provider response')
        data=res.read(limit+1)
    valid(len(data)<=limit,'Artwork response too large')
    return data
def verified_artist(name,names):
    return key(name) in {key(n) for n in names} or any(credits(name)==credits(n) for n in names)
def alternate_rate():
    with GUARD:
        now=time.monotonic()
        ALT_RATE[:]=[x for x in ALT_RATE if now-x<60]
        if len(ALT_RATE)>=12:return False
        ALT_RATE.append(now)
    return True
def deezer_art(who,song,release,deadline,settings):
    names=aliases(who,settings)
    qkey='deezer-v1:'+key(who)+'|'+title(song)+'|'+album(release)
    rows=memo(qkey)
    if rows is None:
        rows=[]
        for term in (names[0]+' '+track_text(song),track_text(song)):
            if time.monotonic()>=deadline-1 or not alternate_rate():break
            try:
                query=urllib.parse.urlencode(dict(q=clean(term),limit=40))
                response=json.loads(scoped_fetch('https://api.deezer.com/search?'+query,deadline,1000000,deezer_host))
            except Exception:continue
            for item in response.get('data',[]):
                name=clean(item.get('artist',{}).get('name'))
                record=item.get('album',{})
                alb=clean(record.get('title'))
                url=record.get('cover_xl') or record.get('cover_big') or ''
                if not verified_artist(name,names) or title(item.get('title'))!=title(song):continue
                if album(release) and album(alb)!=album(release):continue
                if not https_host(url,lambda h:h.endswith('.dzcdn.net')):continue
                rows.append(dict(artist=name,album=alb,url=url,via='deezer'))
            if rows:break
        # Don't choose arbitrarily between different albums when the player omitted its release.
        if len({album(r['album']) for r in rows})!=1:rows=[]
        remember(qkey,rows[:3],43200 if rows else 120)
    for row in rows[:2]:
        try:
            data=scoped_fetch(row['url'],deadline,4000000,deezer_host)
            w,h=jpeg_dimensions(data)
            if min(w,h)>=320 and max(w,h)<=4096:return row,data
        except Exception:continue
    return None
def mb_json(path,query,deadline):
    global LAST_MB
    while True:
        with GUARD:
            delay=1.1-(time.monotonic()-LAST_MB)
            if delay<=0:
                LAST_MB=time.monotonic();break
        if time.monotonic()+delay>=deadline-.25:raise TimeoutError()
        time.sleep(delay)
    return json.loads(fetch('https://musicbrainz.org/ws/2/'+path+'?'+urllib.parse.urlencode(query),deadline,1200000))
def mbid(value):
    return bool(re.fullmatch(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}',str(value),re.I))
def archive_art(who,song,release,deadline,settings):
    if not album(release):return None
    names=aliases(who,settings)
    ident='archive-v1:'+key(who)+'|'+album(release)
    rows=memo(ident)
    if rows is None:
        # Album title search avoids punctuation problems in artist queries. Every
        # result still must pass the exact canonical artist and album comparison.
        name=re.sub(r'\s+[-–]\s+(?:single|ep)$','',release,flags=re.I)
        term='release:"'+re.sub(r'["\\]',' ',name)+'"'
        found=mb_json('release/',dict(query=term,fmt='json',limit=25),deadline).get('releases',[])
        rows=[]
        for item in found:
            ars=item.get('artist-credit',[])
            artistname=''.join(clean(a.get('name') or a.get('artist',{}).get('name'))+str(a.get('joinphrase','')) for a in ars).strip()
            if not verified_artist(artistname,names) or album(item.get('title'))!=album(release):continue
            if item.get('status','Official').casefold()!='official':continue
            rid=item.get('id');gid=item.get('release-group',{}).get('id')
            if not mbid(rid) or not mbid(gid):continue
            rows.append(dict(artist=artistname,album=clean(item['title']),rid=rid,gid=gid,via='archive'))
        if len({r['gid'] for r in rows})!=1:rows=[]
        remember(ident,rows[:4],604800 if rows else 300)
    if not rows:return None
    row=rows[0]
    for kind,value in [('release-group',row['gid']),('release',row['rid'])]:
        try:
            data=scoped_fetch('https://coverartarchive.org/'+kind+'/'+value+'/front-1200',deadline,4000000,archive_host)
            w,h=jpeg_dimensions(data)
            if 320<=min(w,h) and max(w,h)<=4096:return row,data
        except Exception:continue
    # Sometimes the release has no archive image but MusicBrainz links to a
    # specific Apple album. A verified direct lookup bypasses ambiguous search.
    if time.monotonic()<deadline-1.5:
        detail=mb_json('release/'+row['rid'],dict(inc='url-rels',fmt='json'),deadline)
        for rel in detail.get('relations',[]):
            link=rel.get('url',{}).get('resource','')
            u=urllib.parse.urlsplit(link)
            match=re.search(r'/album/(?:[^/]+/)?(\d+)/?$',u.path)
            if u.netloc!='music.apple.com' or u.scheme!='https' or not match:continue
            result=json.loads(fetch('https://itunes.apple.com/lookup?'+urllib.parse.urlencode(dict(id=match.group(1),entity='song')),deadline,1200000))
            for item in result.get('results',[]):
                url=item.get('artworkUrl100','')
                if not verified_artist(clean(item.get('artistName')),names) or album(item.get('collectionName'))!=album(release) or not trusted(url):continue
                if item.get('wrapperType')=='track' and title(item.get('trackName'))!=title(song):continue
                direct=dict(artist=clean(item.get('artistName')),album=clean(item.get('collectionName')),url=url,via='linked-apple')
                data=download(direct,deadline)
                if data:return direct,data
    return None
def submit_alt(fn,*args):
    if not ALT_SLOTS.acquire(blocking=False):return None
    try:job=ALT_POOL.submit(fn,*args)
    except Exception:
        ALT_SLOTS.release();return None
    job.add_done_callback(lambda _: ALT_SLOTS.release())
    return job
def secondary_art(who,song,release,deadline,settings):
    funcs=[deezer_art]+([archive_art] if album(release) else [])
    jobs=[j for fn in funcs if (j:=submit_alt(fn,who,song,release,deadline,settings)) is not None]
    best=None;quality=0
    try:
        for job in as_completed(jobs,timeout=max(.1,deadline-time.monotonic())):
            try:result=job.result()
            except Exception:continue
            if not result:continue
            row,data=result;q=min(jpeg_dimensions(data))
            if q>quality:
                best=result;quality=q
                if q>=1200:break
    except TimeoutError:pass
    finally:
        for job in jobs:job.cancel()
    return best
def lookup(d):
    op=d.get('op','auto');who=artist(d.get('artist'));song=clean(d.get('title'));release=clean(d.get('album'))
    deadline=time.monotonic()+19
    if op in ('save','remove','pref'):
        with db() as c:
            if op=='pref':c.execute("INSERT OR REPLACE INTO prefs VALUES('mb',?)",(int(bool(d.get('enabled'))),))
            else:
                valid(key(who),'Enter the artist name.')
                if op=='save':
                    target=artist(d.get('target'))
                    valid(key(target) and key(target)!=key(who),'Use a different catalog name.')
                    c.execute('INSERT OR REPLACE INTO names VALUES(?,?,?)',(key(who),who,target))
                else:c.execute('DELETE FROM names WHERE id=?',(key(who),))
                with CACHE_GUARD:
                    RAM_COVERS.clear()
        return options()
    if op=='info':return options()
    if op=='pick':
        with GUARD:row=OPTIONS.get(d.get('token',''))
        valid(row,'Search again to refresh artwork choices.')
        data=download(row,deadline);valid(data,'Larger image unavailable. Choose another release.')
        return encoded(data,'manual',row['artist'],row['album'])
    valid(key(who),'Enter an artist name.')
    settings=options()
    if op=='browse':
        rows,names=choices(who,song,release,True,deadline,settings)
        # A direct and an alias search can each return dozens of items.
        # Mix artists into the first page so alternatives are reachable.
        buckets={}
        for item in rows:buckets.setdefault(item['artist'],[]).append(item)
        rows=[bucket[i] for i in range(max(map(len,buckets.values()),default=0)) for bucket in buckets.values() if i<len(bucket)]
        public=[]
        with GUARD:
            for row in rows[:24]:
                token=secrets.token_hex(12);OPTIONS[token]=row
                public.append(dict(row,token=token))
            while len(OPTIONS)>100:OPTIONS.pop(next(iter(OPTIONS)))
        return dict(items=public,names=names)
    valid(op=='auto' and title(song),'Missing track details')
    ident=key(who)+'|'+('album:'+album(release) if album(release) else 'song:'+title(song))
    with CACHE_GUARD:
        hit=RAM_COVERS.get(ident)
        if hit and len(hit)>3 and min(jpeg_dimensions(hit[2]))<1000 and time.monotonic()-hit[3]>45:
            RAM_COVERS.pop(ident,None);hit=None
        if hit:
            RAM_COVERS.move_to_end(ident)
            return encoded(hit[2],'memory',hit[0],hit[1])
    # Polling and quick skips can ask for the same album before its first
    # download completes. Share the in-flight lookup instead of downloading twice.
    with CACHE_GUARD:
        hit=RAM_COVERS.get(ident)
        if hit:
            RAM_COVERS.move_to_end(ident)
            return encoded(hit[2],'memory',hit[0],hit[1])
        pending=INFLIGHT.get(ident)
        owner=pending is None
        if owner:
            pending=Future()
            INFLIGHT[ident]=pending
    if not owner:
        shared=pending.result(timeout=max(0.1,deadline-time.monotonic()))
        if shared.get('url') and album(release) and album(shared.get('release'))!=album(release):
            return dict(reason='No shared verified album cover; retrying later')
        return shared
    try:
        # Reserve time for independent catalogs so a slow primary cannot
        # consume the whole request. The existing online fallback preference
        # controls MusicBrainz and the additional public artwork services.
        primary_deadline=min(deadline,time.monotonic()+7) if settings['mb'] else deadline
        result=dict(reason='No verified cover · try Artwork library')
        chosen=None;quality=0
        try:
            rows,names=choices(who,song,release,False,primary_deadline,settings)
            for row in rows[:3]:
                data=download(row,primary_deadline)
                if not data:continue
                q=min(jpeg_dimensions(data))
                if chosen is None or q>quality:chosen=(row,data);quality=q
                if q>=1200:break
        except Exception:
            result=dict(reason='Apple catalog unavailable')
        exact_release=not album(release) or bool(chosen and album(chosen[0]['album'])==album(release))
        if settings['mb'] and (chosen is None or quality<1000 or not exact_release) and time.monotonic()<deadline-1:
            other=secondary_art(who,song,release,deadline,settings)
            if other and (chosen is None or not exact_release and album(other[0]['album'])==album(release) or min(jpeg_dimensions(other[1]))>quality):
                chosen=other
        if chosen:
            row,data=chosen
            # Never cache a different-release track match as album artwork.
            if not album(release) or album(release)==album(row['album']):
                with CACHE_GUARD:
                    RAM_COVERS[ident]=(row['artist'],row['album'],data,time.monotonic())
                    RAM_COVERS.move_to_end(ident)
                    while len(RAM_COVERS)>RAM_COUNT or sum(len(v[2]) for v in RAM_COVERS.values())>RAM_LIMIT:
                        RAM_COVERS.popitem(last=False)
            result=encoded(data,row['via'],row['artist'],row['album'])
        elif settings['mb']:
            result=dict(reason='No verified HD cover from Apple, Deezer or Cover Art Archive')
        pending.set_result(result)
        return result
    except Exception as ex:
        pending.set_exception(ex)
        raise
    finally:
        with CACHE_GUARD:
            if INFLIGHT.get(ident) is pending:INFLIGHT.pop(ident,None)

