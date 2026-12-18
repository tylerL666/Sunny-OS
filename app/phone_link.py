"""Optional single-device private LAN companion. No persistent pairing secrets."""
import ipaddress,json,secrets,socket,threading,time
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[1]
ASSETS={'/':('phone/index.html','text/html; charset=utf-8'),'/phone.js':('phone/phone.js','text/javascript'),'/phone.css':('phone/phone.css','text/css'),'/icon.png':('source/Sunny.png','image/png')}
for name in ('asuka','rei','unit'):
    ASSETS['/'+name+'.jpg']=('web/eva/thumbs/wide-'+name+'.jpg','image/jpeg')
def private(ip):
    try:return any(ipaddress.ip_address(ip) in ipaddress.ip_network(net) for net in ('192.168.0.0/16','172.16.0.0/12','10.0.0.0/8'))
    except ValueError:return False
def addresses():
    ips=[]
    try:
        with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as s:
            s.connect(('192.0.2.1',80))
            ips.append(s.getsockname()[0])
    except OSError:pass
    try:ips.extend(socket.gethostbyname_ex(socket.gethostname())[2])
    except OSError:pass
    return list(dict.fromkeys(ip for ip in ips if private(ip)))
class LocalServer(ThreadingHTTPServer):
    allow_reuse_address=not hasattr(socket,'SO_EXCLUSIVEADDRUSE')
    daemon_threads=True
    def server_bind(self):
        if hasattr(socket,'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        super().server_bind()
    def verify_request(self,request,client_address):
        request.settimeout(4)
        return private(client_address[0])
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def send(self,status,obj,kind='application/json'):
        body=obj if isinstance(obj,bytes) else json.dumps(obj,allow_nan=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; img-src 'self' https://i.ytimg.com https://*.googleusercontent.com https://*.ggpht.com https://*.mzstatic.com")
        self.end_headers();self.wfile.write(body)
    def do_GET(self):
        if self.headers.get('Host')!=self.server.host:return self.send(403,{})
        name=urlsplit(self.path).path
        if name not in ASSETS:return self.send(404,{})
        file,kind=ASSETS[name]
        self.send(200,(ROOT/file).read_bytes(),kind)
    def do_POST(self):
        s=self.server
        if self.headers.get('Host')!=s.host or self.headers.get('Origin') not in (None,'http://'+s.host) or self.headers.get('Content-Type')!='application/json':return self.send(403,{})
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 1<=n<=1024:raise ValueError()
            data=json.loads(self.rfile.read(n))
            if not isinstance(data,dict):raise ValueError()
        except (ValueError,RecursionError):return self.send(400,{})
        now=time.monotonic()
        with s.lock:
            if not s.active or now>s.end:return self.send(410,{})
            if self.path=='/pair':
                if s.token or now>s.deadline or s.tries>=6:return self.send(409,{})
                s.tries+=1
                if data.get('pin')!=s.pin:return self.send(403,{})
                s.token=secrets.token_urlsafe(32);s.pin=''
                return self.send(200,dict(token=s.token))
            token=self.headers.get('Authorization','')
            if not s.token or not token.isascii() or not secrets.compare_digest(token,'Bearer '+s.token):return self.send(401,{})
            if self.path=='/state':return self.send(200,s.snapshot)
            if self.path=='/disconnect':
                s.active=False;return self.send(200,{})
            if self.path!='/command':return self.send(404,{})
            cmd=data.get('cmd')
            if cmd not in ('prev','play','next','mute','up','down','search'):return self.send(400,{})
            if now-s.last<.18:return self.send(429,{})
            msg={'cmd':cmd}
            if cmd=='search':
                q=data.get('query')
                if not isinstance(q,str) or not 1<=len(q.strip())<=120 or not q.isprintable():return self.send(400,{})
                msg['query']=q.strip()
            s.last=now
            s.notify(-66,msg)
            self.send(202,{'ok':True})
class Link:
    def __init__(self,notify):
        self.notify=notify;self.guard=threading.Lock();self.server=None
    def stop(self):
        s=self.server
        if s:
            with s.lock:s.active=False;s.token='';s.snapshot={}
            self.server=None;s.shutdown();s.server_close()
    def action(self,d):
        with self.guard:
            op=d.get('op')
            if op=='stop':self.stop();return {}
            if op=='addresses':return {'ips':addresses()}
            if op=='start':
                ip=d.get('ip')
                if ip not in addresses():raise ValueError('Select a private Wi-Fi or Ethernet address.')
                self.stop()
                s=LocalServer((ip,48665),Handler)
                s.host=ip+':48665';s.notify=self.notify;s.lock=threading.Lock()
                s.snapshot={};s.active=True;s.token='';s.pin='%06d'%secrets.randbelow(1000000)
                s.tries=0;s.last=0;s.deadline=time.monotonic()+300;s.end=time.monotonic()+28800
                self.server=s
                threading.Thread(target=s.serve_forever,args=(.1,),daemon=True).start()
                return {'url':'http://'+s.host+'/', 'pin':s.pin}
            s=self.server
            if not s:return {'active':False}
            with s.lock:
                if s.active and time.monotonic()<s.end and (s.token or (s.tries<6 and time.monotonic()<s.deadline)):
                    s.snapshot={k:d.get(k) for k in ('title','artist','playing','cover','cpu','gpu','temp','ram','message')}
                    return {'active':True,'paired':bool(s.token)}
            self.stop();return {'active':False}
