"""Read and control only Windows-published media sessions."""
import asyncio,base64,datetime,hashlib
manager=None
cover_key=None
cover_data=''
def label(app):
    name=app.lower()
    if name in ('sunny','sunny.exe','msedgewebview2.exe'):return 'Sunny player'
    if 'chrome' in name:return 'Google Chrome'
    if 'youtube' in name:return 'YouTube Music' if 'music' in name else 'YouTube'
    if 'spotify' in name:return 'Spotify'
    if 'edge' in name:return 'Microsoft Edge'
    if 'firefox' in name:return 'Firefox'
    return app.split('!')[-1][:55] or 'Windows player'

def choose(sources,want):
    if want!='auto':return next((x for x in sources if x['id']==want),None)
    return max(sources,key=lambda x:(x['playing'],x['name'] in ('Google Chrome','YouTube Music','YouTube'),x['current']),default=None)

def timeline(s,playing):
    t=s.get_timeline_properties()
    start=t.start_time.total_seconds()
    length=(t.end_time-t.start_time).total_seconds()
    position=t.position.total_seconds()-start
    if not 0<length<604800:return dict(length=0,position=0,seek=False)
    rate=s.get_playback_info().playback_rate or 1
    if playing:
        elapsed=(datetime.datetime.now(datetime.timezone.utc)-t.last_updated_time.astimezone(datetime.timezone.utc)).total_seconds()
        if 0<elapsed<length:position+=elapsed*rate
    return dict(position=max(0,min(length,position)),length=length,rate=rate,seek=bool(s.get_playback_info().controls.is_playback_position_enabled))

async def cover(ref):
    from winrt.windows.storage.streams import DataReader
    stream=await ref.open_read_async()
    try:
        size=stream.size
        if not 0<size<=8000000:return ''
        reader=DataReader(stream.get_input_stream_at(0))
        try:
            buf=bytearray(await reader.load_async(size))
            reader.read_bytes(buf)
            for signature,fmt in [(b'\xff\xd8','jpeg'),(b'\x89PNG','png'),(b'RIFF','webp'),(b'BM','bmp')]:
                if buf.startswith(signature):return 'data:image/'+fmt+';base64,'+base64.b64encode(buf).decode('ascii')
        finally: reader.close()
    finally:stream.close()
    return ''

async def execute(d):
    global manager,cover_key,cover_data
    if manager is None:
        from winrt.runtime import init_apartment,ApartmentType
        try:init_apartment(ApartmentType.MULTI_THREADED)
        except OSError as e:
            if getattr(e,'winerror',0)!=-2147417850:raise
        import winrt.windows.foundation,winrt.windows.foundation.collections,winrt.windows.media,winrt.windows.storage.streams
        from winrt.windows.media.control import GlobalSystemMediaTransportControlsSessionManager as Sessions
        manager=await Sessions.request_async()
    current=manager.get_current_session()
    active=current.source_app_user_model_id if current else ''
    sources=[];devices={};counts={}
    for s in manager.get_sessions():
        try:
            app=s.source_app_user_model_id
            state=s.get_playback_info()
            counts[app]=counts.get(app,0)+1
            ident=hashlib.sha256((app+str(counts[app])).encode()).hexdigest()[:18]
            title=label(app)
            if counts[app]>1:title+=' '+str(counts[app])
            devices[ident]=s
            sources.append(dict(id=ident,name=title,current=app==active,playing=int(state.playback_status)==4))
        except Exception:continue
    src=choose(sources,d.get('source','auto'))
    cmd=d.get('cmd','info')
    if not src:
        if cmd!='info':raise ValueError('Player closed. Select an active source.')
        return dict(sources=sources,track=None)
    s=devices[src['id']]
    if cmd!='info':
        if cmd=='seek':
            t=s.get_timeline_properties()
            dest=t.start_time+(t.end_time-t.start_time)*max(0,min(float(d['ratio']),1))
            ok=await s.try_change_playback_position_async(round(dest.total_seconds()*10000000))
        else:
            op={'prev':s.try_skip_previous_async,'next':s.try_skip_next_async,'play':s.try_toggle_play_pause_async}[cmd]
            ok=await op()
        if not ok:raise ValueError('This player did not accept that control.')
        return dict(ok=True)
    props=await s.try_get_media_properties_async()
    item=dict(src,title=(props.title if props else '') or 'Untitled media',artist=(props.artist if props else '') or '',album=(props.album_title if props else '') or '')
    try:item.update(timeline(s,src['playing']))
    except Exception:item.update(length=0,position=0,seek=False)
    key=(src['id'],item['title'],item['artist'],item['album'],bool(props and props.thumbnail))
    if key!=cover_key:
        cover_data=''
        if props and props.thumbnail:
            try:cover_data=await asyncio.wait_for(cover(props.thumbnail),2)
            except Exception:pass
        cover_key=key
    digest=hashlib.sha256(cover_data.encode('ascii')).hexdigest()[:16]
    item['artKey']=digest
    if d.get('artKey')!=digest:item['art']=cover_data
    return dict(sources=sources,track=item)
