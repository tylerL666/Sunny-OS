import sys,json,threading,asyncio,concurrent.futures,traceback
import sunny,music

out=sys.stdout.buffer
sys.stdout=sys.stderr
lock=threading.Lock()
def reply(n,result):
    packet=json.dumps(dict(id=n,result=result),ensure_ascii=True,allow_nan=False).encode('ascii')
    with lock:
        out.write(packet+b'\n')
        out.flush()

phone=None

async def handle(line):
    global phone
    n=-1
    try:
        message=json.loads(line)
        n=message['id']
        key=message['key']
        data=message['data']
        if key=='updates':
            import updates
            result=await asyncio.to_thread(updates.action,data)
        elif key=='diagnostics':
            import diagnostics
            result=await asyncio.to_thread(diagnostics.report)
        elif key=='phonelink':
            if phone is None:
                import phone_link
                phone=phone_link.Link(reply)
            result=await asyncio.to_thread(phone.action,data)
        elif key=='discover':
            import discover
            result=await asyncio.to_thread(discover.search,data)
        elif key=='music' and data.get('cmd')=='albumart':
            import albumart
            result=await asyncio.to_thread(albumart.lookup,data)
        elif key=='music':
            async with music_lock:
                result=await asyncio.wait_for(music.execute(data),6)
        else:result=await asyncio.to_thread(sunny.action,key,data)
        reply(n,result)
    except ConnectionRefusedError:reply(n,dict(error='Start OpenRGB’s SDK Server on port 6742, then scan again.'))
    except Exception as e:reply(n,dict(error=str(e)[:170] or type(e).__name__))

async def main():
    global music_lock
    music_lock=asyncio.Lock()
    jobs=set()
    while True:
        line=await asyncio.to_thread(sys.stdin.buffer.readline)
        if not line:break
        task=asyncio.create_task(handle(line))
        jobs.add(task);task.add_done_callback(jobs.discard)
    if jobs:await asyncio.gather(*jobs)
if __name__=='__main__':asyncio.run(main())

