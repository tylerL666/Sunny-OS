using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Linq;
using System.Diagnostics;
using System.Text;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly: AssemblyTitle("Sunny OS • MAGI")]
[assembly: AssemblyVersion("5.9.0.0")]
partial class Sunny : Form {
    const string home="https://sunny.local/index.html";
    static string folder=AppDomain.CurrentDomain.BaseDirectory;
    static string state=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"SunnyOS","Rei");
    static string preference=Path.Combine(state,"display.txt");
    static string shortcut=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup),"Sunny OS - Rei Edition.lnk");
    WebView2 view=new WebView2();
    JavaScriptSerializer json=new JavaScriptSerializer(){MaxJsonLength=8000000};
    Process worker;
    DateTime lastWorkerStart=DateTime.MinValue;
    void EnsureWorker(){
        if(worker!=null&&!worker.HasExited)return;
        if(DateTime.UtcNow-lastWorkerStart<TimeSpan.FromSeconds(5))throw new Exception("Local service is recovering. Try again shortly.");
        if(worker!=null){worker.Dispose();worker=null;}
        StartWorker();
    }
    Dictionary<string,string> games=new Dictionary<string,string>();
    static string localGamesFile=Path.Combine(state,"local-games.json");
    static bool LocalGamePath(string path){
        return !string.IsNullOrEmpty(path)&&path.Length<4096&&path.Length>3&&char.IsLetter(path[0])&&path[1]==':'&&path[2]=='\\'&&
            (path.EndsWith(".exe",StringComparison.OrdinalIgnoreCase)||path.EndsWith(".lnk",StringComparison.OrdinalIgnoreCase));
    }
    void LoadLocalGames(){
        try{
            if(!File.Exists(localGamesFile)||new FileInfo(localGamesFile).Length>1048576)return;
            foreach(var path in json.Deserialize<string[]>(File.ReadAllText(localGamesFile)).Where(LocalGamePath).Distinct(StringComparer.OrdinalIgnoreCase).Take(500))
                games[Guid.NewGuid().ToString("N")]=path;
        }catch{}
    }
    void SaveLocalGames(){
        var temp=localGamesFile+".tmp";
        File.WriteAllText(temp,json.Serialize(games.Values.ToArray()));
        if(File.Exists(localGamesFile))File.Replace(temp,localGamesFile,null);
        else File.Move(temp,localGamesFile);
    }
    object LocalGameEntry(string token,string path){
        return new{id=token,title=Path.GetFileNameWithoutExtension(path),source="Local",path=path};
    }
    string choice="secondary";
    bool full=false,closed=false;
    Rectangle saved;
    FormWindowState savedState;
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window,int attribute,ref int value,int size);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr value);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr win,int cmd);
    static Mutex single;
    static string startupReceipt;
    static void ConfirmStartup(){
        if(String.IsNullOrEmpty(startupReceipt))return;
        try{File.WriteAllText(startupReceipt,"ready");startupReceipt=null;}catch{}
    }
    [STAThread] static void Main(string[] args) {
        try {
            bool first;
            single=new Mutex(true,@"Local\SunnyOSReiDesktop2",out first);
            if(!first){
                foreach(var p in Process.GetProcessesByName(Process.GetCurrentProcess().ProcessName))
                    if(p.MainWindowTitle=="Sunny OS • MAGI"){ShowWindow(p.MainWindowHandle,9);SetForegroundWindow(p.MainWindowHandle);break;}
                return;
            }
            var ready=args.FirstOrDefault(a=>a.StartsWith("--update-ready=",StringComparison.Ordinal));
            if(ready!=null){
                var job=ready.Substring("--update-ready=".Length);
                if(System.Text.RegularExpressions.Regex.IsMatch(job,@"\Abuild-[a-z0-9_]+\z")){
                    var target=Path.Combine(folder,".sunny-updates",job);
                    if(Directory.Exists(target)&&File.Exists(Path.Combine(target,"ready"))&&
                        (File.GetAttributes(target)&FileAttributes.ReparsePoint)==0)
                        startupReceipt=Path.Combine(target,"startup-ready");
                }
            }
            if(args.Contains("--login"))for(int n=0;n<12&&Screen.AllScreens.Length<2;n++)Thread.Sleep(1000);
            Application.EnableVisualStyles();
            Directory.CreateDirectory(state);
            Application.Run(new Sunny());
            GC.KeepAlive(single);
        }catch(Exception ex){MessageBox.Show(ex.Message,"Sunny OS");}
    }
    Screen Target(){
        var list=Screen.AllScreens;
        return list.FirstOrDefault(s=>s.DeviceName==choice)??(choice=="primary"?Screen.PrimaryScreen:list.FirstOrDefault(s=>!s.Primary))??Screen.PrimaryScreen;
    }
    void PositionWindow(){
        var s=Target();
        if(full){Bounds=s.Bounds;return;}
        WindowState=FormWindowState.Normal;
        var r=s.WorkingArea;int w=Math.Min(r.Width,1350),h=Math.Min(r.Height,910);
        Bounds=new Rectangle(r.X+(r.Width-w)/2,r.Y+(r.Height-h)/2,w,h);
        WindowState=FormWindowState.Maximized;
    }
    void ToggleFull(){
        if(!full){
            savedState=WindowState;saved=RestoreBounds;
            var rect=Screen.FromControl(this).Bounds;
            WindowState=FormWindowState.Normal;
            FormBorderStyle=FormBorderStyle.None;
            Bounds=rect;
        }else{
            FormBorderStyle=FormBorderStyle.Sizable;
            if(saved.Width>0)Bounds=saved;
            WindowState=savedState;
        }
        full=!full;
        ThemeCaption();
    }
    Sunny(){
        VoiceInit();
        LoadLocalGames();
        Text="Sunny OS • MAGI";Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        HandleCreated+=(a,b)=>ThemeCaption();
        BackColor=Color.FromArgb(8,17,29);StartPosition=FormStartPosition.Manual;MinimumSize=new Size(380,440);
        if(File.Exists(preference))choice=File.ReadAllText(preference).Trim();
        var r=Target().WorkingArea;Bounds=new Rectangle(r.X+20,r.Y+20,860,600);
        view.DefaultBackgroundColor=BackColor;view.Dock=DockStyle.Fill;Controls.Add(view);
        Shown+=async (a,b)=>{
            try{
                PositionWindow();
                var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(state,"Profile"));
                await view.EnsureCoreWebView2Async(env);
                var core=view.CoreWebView2;
                core.Settings.AreDevToolsEnabled=false;
                core.Settings.AreDefaultContextMenusEnabled=false;
                core.Settings.AreBrowserAcceleratorKeysEnabled=false;
                core.Settings.IsStatusBarEnabled=false;
                core.Settings.IsZoomControlEnabled=false;
                core.Settings.AreHostObjectsAllowed=false;
                core.SetVirtualHostNameToFolderMapping("sunny.local",Path.Combine(folder,"web"),CoreWebView2HostResourceAccessKind.Deny);
                core.NavigationStarting+=(sender,e)=>{if(e.Uri!=home)e.Cancel=true;};
                core.NewWindowRequested+=(sender,e)=>e.Handled=true;
                core.WebMessageReceived+=Receive;
                EnsureWorker();
                core.NavigationCompleted+=(sender,e)=>{if(e.IsSuccess&&core.Source==home&&worker!=null&&!worker.HasExited)ConfirmStartup();};
                core.Navigate(home);
            }catch(Exception ex){
                MessageBox.Show("Extract the entire folder and check the Microsoft Edge WebView2 Runtime.\n\n"+ex.Message,"Sunny OS");Close();
            }
        };
        FormClosed+=(a,b)=>{closed=true;chromeTips.Dispose();StopVoice();voiceLimit.Dispose();ReleaseOutput();try{if(worker!=null&&!worker.HasExited){worker.StandardInput.Close();if(!worker.WaitForExit(600))worker.Kill();}}catch{}};
    }
    Dictionary<string,Panel> panes=new Dictionary<string,Panel>();
    Dictionary<string,WebView2> players=new Dictionary<string,WebView2>();
    const string chatHome="https://chatgpt.com/", musicHome="https://music.youtube.com/";
    void External(string target){Process.Start(new ProcessStartInfo(target){UseShellExecute=true});}
    void CloseSite(string key){
        if(!panes.ContainsKey(key))return;
        if(key=="Music"&&voiceMode!="off"){StopVoice();VoiceStatus("Music closed · microphone off");}
        panes[key].Dispose();panes.Remove(key);players.Remove(key);browserBars.Remove(key);Dashboard();
    }
    async void ReadArt(int id){
        try{
            WebView2 music;
            if(players.TryGetValue("Music",out music)&&music.CoreWebView2!=null&&new Uri(music.CoreWebView2.Source).GetLeftPart(UriPartial.Authority)=="https://music.youtube.com"){
                string raw=await music.CoreWebView2.ExecuteScriptAsync(@"(()=>{if(location.origin!=='https://music.youtube.com')return null;const m=navigator.mediaSession?.metadata,bar=document.querySelector('ytmusic-player-bar'),v=document.querySelector('video,audio');
const clean=x=>String(x||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const barTitle=bar?.querySelector('.title')?.textContent?.trim()||'';
const aligned=!barTitle||!m?.title||clean(barTitle)===clean(m.title);
const title=aligned?(m?.title||barTitle):barTitle;
if(!title)return null;
const byline=bar?.querySelector('.byline');
const creditLinks=Array.from(byline?.querySelectorAll('a')||[]);
const albumLink=creditLinks.find(a=>a.href?.includes('/browse/MPRE'));
const barArtist=creditLinks.filter(a=>a!==albumLink).map(a=>a.textContent?.trim()).filter(Boolean).join(', ')||bar?.querySelector('.byline a')?.textContent?.trim()||'';
const performer=aligned?(m?.artist||barArtist):barArtist;
const release=aligned?(m?.album||albumLink?.textContent?.trim()||''):(albumLink?.textContent?.trim()||'');
if(!aligned&&!performer)return null;
const links=[...(aligned?Array.from(m?.artwork||[]).sort((a,b)=>parseInt(b.sizes)-parseInt(a.sizes)).map(x=>x.src):[]),bar?.querySelector('img.image, #song-image img, img')?.src,...(aligned?[document.querySelector('ytmusic-player #song-image img')?.src]:[])];
let next=null;
try{
 const queue=Array.from(document.querySelectorAll('ytmusic-player-queue-item'));
 const active=queue.findIndex(e=>e.hasAttribute('selected')||e.getAttribute('aria-selected')==='true'||e.selected===true);
 const item=active>=0?queue[active+1]:null;
 if(item){
  const titleNext=(item.querySelector('.song-title, .title')?.textContent||'').trim();
  const byline=item.querySelector('.byline, .subtitle');
  const links=Array.from(byline?.querySelectorAll('a')||[]);
  const albumLink=links.find(a=>a.href.includes('/browse/MPRE'));
  const artistNext=(links.filter(a=>a!==albumLink).map(a=>a.textContent.trim()).filter(Boolean).join(', ')||byline?.textContent?.split(' • ')[0]?.trim()||'');
  const image=item.querySelector('img');
  const url=image?.currentSrc||image?.src||'';
  if(titleNext&&artistNext&&url.startsWith('https://')&&url.length<1500)next={title:titleNext.slice(0,180),artist:artistNext.slice(0,180),album:albumLink?.textContent?.trim()?.slice(0,180)||'',urls:[url]};
 }
}catch{}
return {position:v?.currentTime||0,length:Number.isFinite(v?.duration)?v.duration:0,rate:v?.playbackRate||1,title,artist:performer,album:release,playing:v?!v.paused:navigator.mediaSession.playbackState==='playing',urls:[...new Set(links.filter(x=>x&&x.startsWith('https://')&&x.length<1500))].slice(0,4),next}})()");
                if(!closed&&raw.Length<16384&&raw.StartsWith("{")){Send(id,json.DeserializeObject(raw));return;}
            }
        }catch{}
        if(!closed)Send(id,new{});
    }
    Color browserBase=Color.FromArgb(15,31,49), browserAccent=Color.LightBlue;
    bool chatEva=true;
    Color browserBackground=Color.FromArgb(8,14,23);
    Dictionary<string,FlowLayoutPanel> browserBars=new Dictionary<string,FlowLayoutPanel>();
    // Lightweight, accessible native buttons with the same palette as the dashboard.
    sealed class ChromeButton : Button {
        Color surface,accent;
        bool pointer,pressed;
        public bool CurrentTab {get;set;}
        public ChromeButton(string label,bool current,Color background,Color panel,Color highlight){
            Text=label;CurrentTab=current;Font=new Font("Segoe UI Semibold",9.5f);
            FlatStyle=FlatStyle.Flat;FlatAppearance.BorderSize=0;
            UseVisualStyleBackColor=false;AutoSize=true;AutoSizeMode=AutoSizeMode.GrowAndShrink;
            Margin=new Padding(2,3,2,3);Padding=new Padding(0);MinimumSize=new Size(30,30);
            SetPalette(background,panel,highlight);
        }
        internal void SetPalette(Color background,Color panel,Color highlight){
            BackColor=background;surface=panel;accent=highlight;ForeColor=Color.FromArgb(226,232,242);Invalidate();
        }
        static Color Mix(Color a,Color b,float fraction){
            return Color.FromArgb((int)(a.R+(b.R-a.R)*fraction),(int)(a.G+(b.G-a.G)*fraction),(int)(a.B+(b.B-a.B)*fraction));
        }
        public override Size GetPreferredSize(Size proposed){
            var text=TextRenderer.MeasureText(Text,Font,new Size(2000,2000),TextFormatFlags.SingleLine|TextFormatFlags.NoPadding);
            int pad=Math.Max(18,Font.Height+4);
            return new Size(Math.Max(34,text.Width+pad),Math.Max(32,Font.Height+14));
        }
        static GraphicsPath Rounded(RectangleF rectangle,float radius){
            var path=new GraphicsPath();float diameter=radius*2;
            path.AddArc(rectangle.X,rectangle.Y,diameter,diameter,180,90);
            path.AddArc(rectangle.Right-diameter,rectangle.Y,diameter,diameter,270,90);
            path.AddArc(rectangle.Right-diameter,rectangle.Bottom-diameter,diameter,diameter,0,90);
            path.AddArc(rectangle.X,rectangle.Bottom-diameter,diameter,diameter,90,90);
            path.CloseFigure();return path;
        }
        protected override void OnPaint(PaintEventArgs e){
            var g=e.Graphics;g.Clear(BackColor);g.SmoothingMode=SmoothingMode.AntiAlias;
            if(Width<6||Height<6)return;
            var r=new RectangleF(1.5f,1.5f,Width-3f,Height-3f);
            float radius=Math.Min(11f,Math.Min(r.Width,r.Height)/2f);
            Color fill=CurrentTab?Mix(surface,accent,.18f):Mix(BackColor,surface,.64f);
            if(pointer)fill=Mix(fill,accent,.10f);
            if(pressed)fill=Mix(fill,accent,.20f);
            using(var path=Rounded(r,radius))
            using(var brush=new SolidBrush(fill))
            using(var border=new Pen(CurrentTab?Mix(surface,accent,.68f):Mix(surface,accent,pointer ? .28f : .10f))){
                g.FillPath(brush,path);g.DrawPath(border,path);
            }
            Color ink=CurrentTab?Mix(accent,Color.White,.28f):ForeColor;
            if(!Enabled)ink=Mix(BackColor,ink,.45f);
            TextRenderer.DrawText(g,Text,Font,ClientRectangle,ink,TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter|TextFormatFlags.SingleLine|TextFormatFlags.NoPrefix|TextFormatFlags.EndEllipsis);
            if(Focused&&ShowFocusCues)ControlPaint.DrawFocusRectangle(g,Rectangle.Inflate(ClientRectangle,-5,-5),ink,fill);
        }
        protected override void OnMouseEnter(EventArgs e){base.OnMouseEnter(e);pointer=true;Invalidate();}
        protected override void OnMouseLeave(EventArgs e){base.OnMouseLeave(e);pointer=false;pressed=false;Invalidate();}
        protected override void OnMouseDown(MouseEventArgs e){base.OnMouseDown(e);pressed=e.Button==MouseButtons.Left;Invalidate();}
        protected override void OnMouseUp(MouseEventArgs e){base.OnMouseUp(e);pressed=false;Invalidate();}
        protected override void OnGotFocus(EventArgs e){base.OnGotFocus(e);Invalidate();}
        protected override void OnLostFocus(EventArgs e){base.OnLostFocus(e);pressed=false;Invalidate();}
    }
    readonly ToolTip chromeTips=new ToolTip{InitialDelay=500,AutoPopDelay=6000,ReshowDelay=150};
    static int ColorRef(Color c){return c.R|(c.G<<8)|(c.B<<16);}
    void ThemeCaption(){
        if(!IsHandleCreated)return;
        try{
            int dark=1;
            if(DwmSetWindowAttribute(Handle,20,ref dark,4)!=0)DwmSetWindowAttribute(Handle,19,ref dark,4);
            // Windows 11 permits custom non-client colors; older Windows ignores these.
            int caption=ColorRef(browserBackground),text=ColorRef(Color.FromArgb(226,232,242)),border=ColorRef(browserBase);
            DwmSetWindowAttribute(Handle,35,ref caption,4);
            DwmSetWindowAttribute(Handle,36,ref text,4);
            DwmSetWindowAttribute(Handle,34,ref border,4);
        }catch{}
    }
    async void ApplyChatTheme(){
        try{
            WebView2 w; if(!players.TryGetValue("Chat",out w)||w.CoreWebView2==null)return;
            var core=w.CoreWebView2; Uri u;
            if(!Uri.TryCreate(core.Source,UriKind.Absolute,out u)||u.Scheme!="https"||u.Host!="chatgpt.com")return;
            string css=chatEva ? "html:root,html.dark,html.light,body{color-scheme:dark;--main-surface-primary:"+ColorTranslator.ToHtml(browserBackground)+";--main-surface-secondary:"+ColorTranslator.ToHtml(browserBase)+";--main-surface-tertiary:"+ColorTranslator.ToHtml(browserBase)+";--sidebar-surface-primary:"+ColorTranslator.ToHtml(browserBase)+";--sidebar-surface-secondary:"+ColorTranslator.ToHtml(browserBase)+";--text-primary:#f0f4fa;--text-secondary:#c2cbd8;--text-tertiary:#aab6c6;--border-light:rgba(255,255,255,.15);--border-medium:rgba(255,255,255,.24);--theme-accent:"+ColorTranslator.ToHtml(browserAccent)+";} body{background:var(--main-surface-primary)!important;color:var(--text-primary);} main{background:radial-gradient(ellipse at 80% 0%,var(--main-surface-secondary),var(--main-surface-primary) 75%)!important;} #stage-slideover-sidebar{background:var(--sidebar-surface-primary)!important;} #stage-slideover-sidebar,nav[aria-label]{border-color:var(--border-light);} #prompt-textarea{caret-color:var(--theme-accent);} form:has(#prompt-textarea){border-radius:26px;} ::selection{background:var(--theme-accent);color:#10141a;} :focus-visible{outline-color:var(--theme-accent)!important;} *{scrollbar-color:var(--theme-accent) transparent;}" : "";
            await core.ExecuteScriptAsync("(()=>{if(location.origin!=='https://chatgpt.com')return;let s=document.getElementById('sunny-eva-style');if(s)s.remove();const css="+json.Serialize(css)+";if(!css)return;s=document.createElement('style');s.id='sunny-eva-style';s.textContent=css;document.head.appendChild(s);})()");
        }catch{}
    }
    void BrowserTheme(Dictionary<string,object> d){
        try { browserBase=ColorTranslator.FromHtml((string)d["surface"]); browserAccent=ColorTranslator.FromHtml((string)d["ice"]); } catch {}
        try { browserBackground=ColorTranslator.FromHtml((string)d["base"]); } catch {}
        foreach(var bar in browserBars.Values){
            if(bar.IsDisposed)continue;
            bar.BackColor=browserBackground;
            foreach(Control c in bar.Controls){
                var chrome=c as ChromeButton;
                if(chrome!=null)chrome.SetPalette(browserBackground,browserBase,browserAccent);
                else {c.ForeColor=Color.FromArgb(226,232,242);if(c is TextBox)c.BackColor=browserBase;}
            }
        }
        ThemeCaption();
        ApplyChatTheme();ApplyDiscordTheme();ApplyMusicTheme();
    }
    bool discordEva=true;
    async void ApplyDiscordTheme(){
        try { WebView2 w; if(!players.TryGetValue("Discord",out w)||w.CoreWebView2==null)return;
        var core=w.CoreWebView2; Uri u; if(!Uri.TryCreate(core.Source,UriKind.Absolute,out u)||u.Host!="discord.com"||u.Scheme!="https")return;
        string css=discordEva?"html body{--background-primary:"+ColorTranslator.ToHtml(browserBackground)+";--background-secondary:"+ColorTranslator.ToHtml(browserBase)+";--background-tertiary:"+ColorTranslator.ToHtml(browserBackground)+";--background-base-low:"+ColorTranslator.ToHtml(browserBase)+";--background-base-lower:"+ColorTranslator.ToHtml(browserBackground)+";--brand-500:"+ColorTranslator.ToHtml(browserAccent)+";--text-brand:"+ColorTranslator.ToHtml(browserAccent)+";}" : "";
        await core.ExecuteScriptAsync("(()=>{if(location.origin!=='https://discord.com')return;let s=document.getElementById('sunny-discord-style');if(s)s.remove();const css="+json.Serialize(css)+";if(css){s=document.createElement('style');s.id='sunny-discord-style';s.textContent=css;document.head.appendChild(s);}})()");
        }catch{}
    }
    bool musicEva=true;
    async void ApplyMusicTheme(){
        try{WebView2 w;if(!players.TryGetValue("Music",out w)||w.CoreWebView2==null)return;
        var core=w.CoreWebView2;Uri u;if(!Uri.TryCreate(core.Source,UriKind.Absolute,out u)||u.GetLeftPart(UriPartial.Authority)!="https://music.youtube.com")return;
        string themeFile=Path.Combine(folder,"web","music-surface.css");
        string css=musicEva&&File.Exists(themeFile)?"html{--sunny-music-base:"+ColorTranslator.ToHtml(browserBackground)+";--sunny-music-surface:"+ColorTranslator.ToHtml(browserBase)+";--sunny-music-accent:"+ColorTranslator.ToHtml(browserAccent)+";}"+File.ReadAllText(themeFile):"";
        // The WebView is an opaque native surface. Match its loading fill to the app;
        // use the site's own page layers for the glass-like palette, not fake transparency.
        w.DefaultBackgroundColor=musicEva?browserBackground:Color.FromArgb(10,10,10);
        await core.ExecuteScriptAsync("(()=>{if(location.origin!=='https://music.youtube.com')return;let s=document.getElementById('sunny-music-style');if(s)s.remove();const css="+json.Serialize(css)+";if(css){s=document.createElement('style');s.id='sunny-music-style';s.textContent=css;document.head.appendChild(s);}})()");
        }catch{}
    }
    [DllImport("user32.dll")] static extern void keybd_event(byte key,byte scan,uint flags,UIntPtr extra);
    void MediaKey(byte key){keybd_event(key,0,1,UIntPtr.Zero);keybd_event(key,0,3,UIntPtr.Zero);}
    void Dashboard(){foreach(var p in panes.Values)if(p.Visible)p.Hide();view.BringToFront();view.Focus();if(!closed)view.CoreWebView2.ExecuteScriptAsync("window.sunnyHostCovered?.(false);if(!document.getElementById('Media').hidden||!document.getElementById('Comms').hidden)show('Overview');else window.sunnyRememberWorkspace?.(window.sunnyCurrentWorkspace?.())");}
    void Resonance(){Dashboard();view.CoreWebView2.ExecuteScriptAsync("show('Media')");}
    void MusicLayout(Dictionary<string,object> d){
        Panel panel;
        bool exists=panes.TryGetValue("Music",out panel);
        if(!(bool)d["visible"]){if(exists)panel.Hide();return;}
        if(panes.Any(pair=>pair.Key!="Music"&&pair.Value.Visible))return;
        Func<string,int,int> pixel=(field,size)=>(int)Math.Round(Math.Min(1,Math.Max(0,Convert.ToDouble(d[field])))*size);
        Rectangle bounds=Rectangle.FromLTRB(pixel("left",view.ClientSize.Width),pixel("top",view.ClientSize.Height),pixel("right",view.ClientSize.Width),pixel("bottom",view.ClientSize.Height));
        if(bounds.Width<50||bounds.Height<50){if(exists)panel.Hide();return;}
        if(!exists){OpenSite("Music");panel=panes["Music"];}
        if(panel.Bounds!=bounds)panel.Bounds=bounds;
        if(!panel.Visible){panel.Show();panel.BringToFront();}
    }
    async void Transport(int id,Dictionary<string,object> d){
        try{
            var core=players["Music"].CoreWebView2;
            string action=(string)d["action"];
            double ratio=Math.Max(0,Math.Min(1,Convert.ToDouble(d["ratio"])));
            string script=@"(()=>{if(location.origin!=='https://music.youtube.com')return false;
            const v=document.querySelector('video,audio'),a="+json.Serialize(action)+@";
            if(!v)return false;
            if(a==='forward'||a==='backward'){if(!Number.isFinite(v.duration))return false;v.currentTime=Math.min(v.duration,Math.max(0,v.currentTime+(a==='forward'?30:-30)));return true}
            if(a==='shuffle'||a==='ordered'){
              const btn=document.querySelector('ytmusic-player-bar .shuffle,ytmusic-player-bar [aria-label*=shuffle i]');
              if(!btn)return false;
              const mode=btn.getAttribute('aria-pressed')||btn.querySelector('[aria-pressed]')?.getAttribute('aria-pressed');
              if(mode!=='true'&&mode!=='false')return false;
              if((a==='shuffle')!==(mode==='true'))btn.click();
              return true
            }
            if(a==='pause'){v.pause();return true}
            if(a==='resume'){v.play().catch(()=>{});return true}
            if(a==='silence'||a==='sound'){v.muted=a==='silence';return true}
            if(a==='restart'){v.currentTime=0;return true}
            if(a==='play'){if(v.paused)v.play();else v.pause();return true}
            if(a==='seek'&&Number.isFinite(v.duration)){v.currentTime=v.duration*"+json.Serialize(ratio)+@";return true}
            const el=document.querySelector(a==='prev'?'ytmusic-player-bar .previous-button':'ytmusic-player-bar .next-button');
            if(!el)return false;el.click();return true})()";
            if(action!="forward"&&action!="backward"&&action!="shuffle"&&action!="ordered"&&action!="pause"&&action!="resume"&&action!="silence"&&action!="sound"&&action!="restart"&&action!="play"&&action!="seek"&&action!="prev"&&action!="next")throw new Exception();
            string result=await core.ExecuteScriptAsync(script);
            if(!closed)Send(id,result=="true"?(object)new{ok=true}:new{error="Use the YouTube Music controls for this track."});
        }catch{if(!closed)Send(id,new{error="YouTube Music controls unavailable."});}
    }
    async void MusicController(int id,string action){
        try{
            if(action!="focus"&&action!="search"&&action!="context")throw new Exception("Unsupported music control.");
            WebView2 web;Panel panel;Uri url;
            if(!players.TryGetValue("Music",out web)||!panes.TryGetValue("Music",out panel)||!panel.Visible||web.CoreWebView2==null||
                !Uri.TryCreate(web.CoreWebView2.Source,UriKind.Absolute,out url)||url.Scheme!="https"||url.Host!="music.youtube.com"||!url.IsDefaultPort)
                throw new Exception("Waiting for YouTube Music.");
            string script="(()=>{if(location.origin!=='https://music.youtube.com'||!window.SunnyController)return false;"+
                (action=="focus"?"":"window.SunnyController.handle("+json.Serialize(action)+");")+"return true})()";
            web.Focus();
            string result=await web.CoreWebView2.ExecuteScriptAsync(script);
            if(!closed)Send(id,result=="true"?(object)new{ok=true}:new{error="Waiting for music controls."});
        }catch(Exception ex){if(!closed)Send(id,new{error=ex.Message});}
    }
    void MusicAction(string action){
        WebView2 w;
        if(!players.TryGetValue("Music",out w)||w.CoreWebView2==null)throw new Exception("Open YouTube Music first.");
        switch(action){
            case "back":if(w.CanGoBack)w.GoBack();break;
            case "forward":if(w.CanGoForward)w.GoForward();break;
            case "reload":w.Reload();break;
            case "theme":musicEva=!musicEva;ApplyMusicTheme();break;
            case "close":CloseSite("Music");break;
        }
    }
    // Embedded pages only receive a fixed navigation message channel. Never attach the
    // dashboard's privileged Receive handler to a third-party WebView.
    void ControllerSiteNavigation(string key,WebView2 web,CoreWebView2WebMessageReceivedEventArgs e){
        try{
            Panel pane;
            if(closed||!ContainsFocus||!web.ContainsFocus||!panes.TryGetValue(key,out pane)||!pane.Visible||web.CoreWebView2==null)return;
            Uri source,current;
            if(!Uri.TryCreate(e.Source,UriKind.Absolute,out source)||!Uri.TryCreate(web.CoreWebView2.Source,UriKind.Absolute,out current)||source.Scheme!="https"||source.AbsoluteUri!=current.AbsoluteUri)return;
            string raw=e.WebMessageAsJson;
            if(raw.Length>200)return;
            var message=json.Deserialize<Dictionary<string,object>>(raw);
            if(message.Count!=2||!message.ContainsKey("type")||!message.ContainsKey("action")||message["type"] as string!="sunny-controller-navigation")return;
            string action=message["action"] as string;
            if(action=="musicReturn"){
                if(key!="Music"||source.Host!="music.youtube.com"||!source.IsDefaultPort)return;
                Dashboard();
                view.CoreWebView2.ExecuteScriptAsync("if(window.sunnyOpenNowPlaying)window.sunnyOpenNowPlaying();else{show('Media');document.getElementById('cinema').click()}");
                return;
            }
            if(action!="home"&&action!="tabPrev"&&action!="tabNext")return;
            string[] tabs={"Overview","Performance","Storage","Frost","Media","Games","Comms","Reminders","Chat","Nexus","Settings"};
            string active=key=="Music"?"Media":key=="Discord"?"Comms":key=="Wallpaper"?"Frost":key;
            int index=Math.Max(0,Array.IndexOf(tabs,active));
            string target=action=="home"?"Overview":tabs[(index+(action=="tabPrev"?-1:1)+tabs.Length)%tabs.Length];
            if(target=="Chat"||target=="Nexus"){OpenSite(target);return;}
            Dashboard();
            view.CoreWebView2.ExecuteScriptAsync("show("+json.Serialize(target)+")");
        }catch{}
    }
    async void OpenSite(string key){
        string url=key=="Wallpaper"?"https://www.evangelion.jp/news/web_screen/":key=="Discord"?"https://discord.com/app":key=="Music"?musicHome:key=="Nexus"?"https://www.google.com/":chatHome,title=key=="Wallpaper"?"EVA ART":key=="Discord"?"COMMS / Discord":key=="Music"?"RESONANCE":key=="Nexus"?"NEXUS":"SUNNY";
        foreach(var other in panes.Where(x=>x.Key!=key&&x.Value.Visible))other.Value.Hide();
        if(key!="Music"&&view.CoreWebView2!=null){
            string workspace=key=="Discord"?"Comms":key=="Wallpaper"?"Frost":key;
            view.CoreWebView2.ExecuteScriptAsync("window.sunnyHostCovered?.(true);window.sunnyRememberWorkspace?.("+json.Serialize(workspace)+")");
        }
        if(panes.ContainsKey(key)){if(!panes[key].Visible){panes[key].Show();panes[key].BringToFront();}if(!players[key].ContainsFocus)players[key].Focus();return;}
        var pane=panes[key]=new Panel{Dock=DockStyle.Fill,BackColor=BackColor};
        var web=players[key]=new WebView2{Dock=DockStyle.Fill,DefaultBackgroundColor=BackColor};
        var bar=new FlowLayoutPanel{Dock=DockStyle.Top,AutoSize=true,AutoSizeMode=AutoSizeMode.GrowAndShrink,BackColor=browserBackground,Padding=new Padding(8,4,8,4),WrapContents=true};
        if(key!="Music")browserBars[key]=bar;
        Func<string,string,bool,Action,ChromeButton> add=(label,tip,active,action)=>{
            var b=new ChromeButton(label,active,browserBackground,browserBase,browserAccent);
            b.AccessibleName=tip;chromeTips.SetToolTip(b,tip);b.Click+=(o,e)=>action();bar.Controls.Add(b);return b;
        };
        Action separator=()=>bar.Controls.Add(new Panel{Width=6,Height=1,Margin=new Padding(1,0,1,0),BackColor=browserBackground,TabStop=false});
        add("Overview","Open dashboard",false,Dashboard);
        add("Resonance","Open music player",key=="Music",Resonance);
        add("Discord","Open Discord",key=="Discord",()=>OpenSite("Discord"));
        add("Sunny","Open Sunny",key=="Chat",()=>OpenSite("Chat"));
        add("Nexus","Open browser",key=="Nexus",()=>OpenSite("Nexus"));
        separator();
        add("←","Go back",false,()=>{if(web.CanGoBack)web.GoBack();});
        add("→","Go forward",false,()=>{if(web.CanGoForward)web.GoForward();});
        add("↻","Reload page",false,()=>{if(web.CoreWebView2!=null)web.Reload();});
        separator();
        ChromeButton theme=null;
        if(key=="Chat")theme=add(chatEva?"EVA":"Native","Toggle app theme",chatEva,()=>{chatEva=!chatEva;theme.Text=chatEva?"EVA":"Native";theme.CurrentTab=chatEva;theme.Invalidate();ApplyChatTheme();});
        if(key=="Discord")theme=add(discordEva?"EVA":"Native","Toggle app theme",discordEva,()=>{discordEva=!discordEva;theme.Text=discordEva?"EVA":"Native";theme.CurrentTab=discordEva;theme.Invalidate();ApplyDiscordTheme();});
        if(key=="Music")theme=add(musicEva?"EVA":"Native","Toggle app theme",musicEva,()=>{musicEva=!musicEva;theme.Text=musicEva?"EVA":"Native";theme.CurrentTab=musicEva;theme.Invalidate();ApplyMusicTheme();});
        add("⛶","Toggle full screen",false,ToggleFull);
        if(key=="Nexus"){var input=new TextBox{Width=240,Text=url,BackColor=browserBase,ForeColor=Color.FromArgb(226,232,242),BorderStyle=BorderStyle.FixedSingle,Margin=new Padding(3,9,3,3)};bar.Controls.Add(input);add("Go","Navigate to address",false,()=>{Uri dest;if(Uri.TryCreate(input.Text,UriKind.Absolute,out dest)&&dest.Scheme=="https"&&web.CoreWebView2!=null)web.CoreWebView2.Navigate(dest.AbsoluteUri);});}
        add("×","Close this app",false,()=>CloseSite(key));
        var address=new Label{Text="Opening "+title+"…",AutoSize=true,ForeColor=Color.FromArgb(226,232,242),Margin=new Padding(8,10,0,0),Font=new Font("Segoe UI",9)};
        if(key=="Nexus")bar.Controls.Add(address);
        var reveal=new Button{Text="Show controls",Dock=DockStyle.Bottom,Height=30,FlatStyle=FlatStyle.Flat,BackColor=browserBase,ForeColor=browserAccent,Visible=false};
        reveal.FlatAppearance.BorderSize=0;reveal.Click+=(o,e)=>bar.Show();bar.VisibleChanged+=(o,e)=>reveal.Visible=!bar.Visible&&pane.Visible;
        if(key=="Music"){pane.Visible=false;pane.Dock=DockStyle.None;bar.Visible=false;}
        else pane.Controls.Add(reveal);
        pane.Controls.Add(web);if(key!="Music")pane.Controls.Add(bar);else bar.Dispose();Controls.Add(pane);pane.BringToFront();
        try{
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(state,key+"Profile"));
            if(pane.IsDisposed)return;
            await web.EnsureCoreWebView2Async(env);
            if(pane.IsDisposed)return;
            var core=web.CoreWebView2;
            core.Settings.AreHostObjectsAllowed=false;
            // The only accepted embedded message is fixed, non-privileged tab navigation.
            core.Settings.IsWebMessageEnabled=true;
            core.WebMessageReceived+=(o,e)=>ControllerSiteNavigation(key,web,e);
            try{
                string controllerFile=Path.Combine(folder,"web","controller.js");
                if(File.Exists(controllerFile))await core.AddScriptToExecuteOnDocumentCreatedAsync("window.__sunnyControllerEmbedded=true;\n"+File.ReadAllText(controllerFile));
            }catch{}
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.IsPasswordAutosaveEnabled=false;
            core.Settings.IsGeneralAutofillEnabled=false;
            core.NavigationStarting+=(o,e)=>{
                Uri u;
                if(!Uri.TryCreate(e.Uri,UriKind.Absolute,out u)||u.Scheme!="https"){e.Cancel=true;return;}
                address.Text="Loading "+u.IdnHost;
            };
            core.SourceChanged+=(o,e)=>{Uri u;if(Uri.TryCreate(core.Source,UriKind.Absolute,out u))address.Text=u.GetLeftPart(UriPartial.Authority);};
            core.NavigationCompleted+=(o,e)=>{
                if(!e.IsSuccess && e.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled)address.Text="Could not load. Try Reload.";
                else if(e.IsSuccess){address.Text=new Uri(core.Source).GetLeftPart(UriPartial.Authority);if(key=="Chat")ApplyChatTheme();if(key=="Discord")ApplyDiscordTheme();if(key=="Music")ApplyMusicTheme();}
            };
            core.NewWindowRequested+=(o,e)=>{
                Uri u;
                if(!e.IsUserInitiated||!Uri.TryCreate(e.Uri,UriKind.Absolute,out u)||u.Scheme!="https"){e.Handled=true;return;}
                // Keep identity-provider popup flows in the same isolated web profile.
                if(u.Host=="accounts.google.com"||u.Host=="login.microsoftonline.com"||u.Host=="login.live.com"||u.Host=="appleid.apple.com"||u.Host=="music.youtube.com"||u.Host=="chatgpt.com"||u.Host.EndsWith(".openai.com"))return;
                e.Handled=true;
                try{core.Navigate(u.AbsoluteUri);}catch{}
            };
            core.Navigate(url);
        }catch(Exception ex){
            if(!pane.IsDisposed){CloseSite(key);MessageBox.Show(title+" could not open. Check WebView2.\n"+ex.Message,"Sunny OS");}
        }
    }
    void StartWorker(){
        lastWorkerStart=DateTime.UtcNow;
        worker=new Process();
        var info=new ProcessStartInfo(Path.Combine(folder,"runtime","python.exe"),"-B -u \""+Path.Combine(folder,"app","worker.py")+"\"");
        info.WorkingDirectory=folder;info.CreateNoWindow=true;info.UseShellExecute=false;
        info.RedirectStandardInput=true;info.RedirectStandardOutput=true;info.RedirectStandardError=true;
        info.StandardOutputEncoding=Encoding.ASCII;
        worker.StartInfo=info;
        worker.OutputDataReceived+=(sender,e)=>{
            string line=e.Data;
            if(closed||!Object.ReferenceEquals(sender,worker)||String.IsNullOrEmpty(line)||!line.StartsWith("{"))return;
            try{BeginInvoke((Action)(()=>{if(!closed)view.CoreWebView2.PostWebMessageAsJson(line);}));}catch{}
        };
        worker.ErrorDataReceived+=(sender,e)=>{};
        try{worker.Start();worker.BeginOutputReadLine();worker.BeginErrorReadLine();}
        catch{try{if(!worker.HasExited)worker.Kill();}catch{}worker.Dispose();worker=null;throw;}
    }
    object Preferences(){
        return new {login=File.Exists(shortcut),display=choice,monitors=Screen.AllScreens.Select(s=>new {id=s.DeviceName,name=s.DeviceName.Split('\\').Last()+"  ·  "+s.Bounds.Width+" × "+s.Bounds.Height+(s.Primary?"  ·  Primary":"")}).ToArray()};
    }
    void Login(bool on){
        if(!on){if(File.Exists(shortcut))File.Delete(shortcut);return;}
        var shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        var link=shell.GetType().InvokeMember("CreateShortcut",BindingFlags.InvokeMethod,null,shell,new object[]{shortcut});
        foreach(var item in new Dictionary<string,string>{{"TargetPath",Application.ExecutablePath},{"WorkingDirectory",folder},{"Arguments","--login"},{"Description","Launch Sunny OS on the selected display"}})
            link.GetType().InvokeMember(item.Key,BindingFlags.SetProperty,null,link,new object[]{item.Value});
        link.GetType().InvokeMember("Save",BindingFlags.InvokeMethod,null,link,null);
        if(!File.Exists(shortcut))throw new IOException("Windows did not create the sign-in shortcut.");
    }
    // COM methods are declared in vtable order. Only the playback endpoint is queried.
    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IRenderEnumerator {
        [PreserveSig] int EnumAudioEndpoints(int flow, uint mask, out IntPtr devices);
        [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IRenderDevice device);
    }
    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IRenderDevice {
        [PreserveSig] int Activate(ref Guid iid, uint context, IntPtr args, [MarshalAs(UnmanagedType.IUnknown)] out object meter);
    }
    [ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPeakReader {
        [PreserveSig] int GetPeakValue(out float value);
    }
    IPeakReader peakReader;
    DateTime checkOutput;
    static void DropAudioObject(object o){
        try{if(o!=null && Marshal.IsComObject(o))Marshal.ReleaseComObject(o);}catch{}
    }
    void ReleaseOutput(){DropAudioObject(peakReader);peakReader=null;}
    float OutputPeak(){
        try{
            if(DateTime.UtcNow>=checkOutput){
                ReleaseOutput();
                checkOutput=DateTime.UtcNow.AddSeconds(6);
                IRenderEnumerator devices=null;
                IRenderDevice device=null;
                try{
                    devices=(IRenderEnumerator)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")));
                    Marshal.ThrowExceptionForHR(devices.GetDefaultAudioEndpoint(0,1,out device));
                    Guid iid=typeof(IPeakReader).GUID;
                    object instance;
                    Marshal.ThrowExceptionForHR(device.Activate(ref iid,23,IntPtr.Zero,out instance));
                    peakReader=(IPeakReader)instance;
                }finally{DropAudioObject(device);DropAudioObject(devices);}
            }
            if(peakReader==null)return -1;
            float peak;
            Marshal.ThrowExceptionForHR(peakReader.GetPeakValue(out peak));
            return peak;
        }catch{ReleaseOutput();checkOutput=DateTime.UtcNow.AddSeconds(3);return -1;}
    }
    void Send(int id,object result){view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new{id,result}));}
    void Receive(object sender,CoreWebView2WebMessageReceivedEventArgs e){
        if(e.Source!=home)return;
        int id=0;
        try{
            string raw=e.WebMessageAsJson;
            if(raw.Length>65536)return;
            var msg=json.Deserialize<Dictionary<string,object>>(raw);
            id=Convert.ToInt32(msg["id"]);
            var d=(Dictionary<string,object>)msg["data"];
            var key=(string)msg["key"];
            switch(key){
            case "browsertheme":BrowserTheme(d);Send(id,new{ok=true});return;
            case "micdevices":Send(id,new{names=MicStream.Devices().Keys.ToArray()});return;
            case "micsample":if(!sampling&&voiceMode=="off")SelectMic(d);SampleMic(id);return;
            case "voice":
                string voiceAction=(string)d["action"];
                if(sampling&&voiceAction!="state")throw new Exception("Wait for microphone playback to finish.");
                if(voiceAction=="set"||voiceAction=="check"){ReadVoicePhrases(d);SelectMic(d);}
                if(voiceAction=="set")VoiceMode((string)d["mode"],(string)d["letter"],d.ContainsKey("sensitive")&&(bool)d["sensitive"]);
                else if(voiceAction=="check")MicCheck();
                else if(voiceAction=="sound")External("ms-settings:sound");
                else if(voiceAction=="privacy")External("ms-settings:privacy-microphone");
                else if(voiceAction=="test")VoiceStart();
                Send(id,new{voice=true,mode=voiceMode,status=voiceState,checking=voiceCheck});return;
            case "outputpeak":Send(id,new{peak=OutputPeak()});return;
            case "ytart":ReadArt(id);return;
            case "transport":Transport(id,d);return;
            case "musiclayout":MusicLayout(d);Send(id,new{ok=true});return;
            case "musiccontroller":MusicController(id,(string)d["action"]);return;
            case "musicaction":MusicAction((string)d["action"]);Send(id,new{ok=true});return;
            case "ytmusic":BrowserTheme(d);Resonance();Send(id,new{ok=true});return;
            case "chat":BrowserTheme(d);OpenSite("Chat");Send(id,new{ok=true});return;
            case "discord":BrowserTheme(d);OpenSite("Discord");Send(id,new{ok=true});return;
            case "wallpapers":BrowserTheme(d);OpenSite("Wallpaper");Send(id,new{ok=true});return;
            case "nexus":BrowserTheme(d);OpenSite("Nexus");Send(id,new{ok=true});return;
            case "browserchat":OpenSite("Chat");Send(id,new{ok=true});return;
            case "nativehealth":
                using(var current=Process.GetCurrentProcess()){
                    long serviceMemory=0;bool serviceAlive=false;
                    try{if(worker!=null&&!worker.HasExited){worker.Refresh();serviceMemory=worker.WorkingSet64;serviceAlive=true;}}catch{}
                    Send(id,new{hostBytes=current.WorkingSet64,workerBytes=serviceMemory,workerAlive=serviceAlive,
                        uptimeSeconds=Math.Max(0,(DateTime.Now-current.StartTime).TotalSeconds),
                        webview=view.CoreWebView2!=null?view.CoreWebView2.Environment.BrowserVersionString:"Unavailable"});
                }return;
            case "diagnostics":break;
            case "preferences":Send(id,Preferences());return;
            case "login":Login((bool)d["on"]);Send(id,Preferences());return;
            case "display":
                string target=(string)d["target"];
                if(target!="primary"&&target!="secondary"&&!Screen.AllScreens.Any(s=>s.DeviceName==target))throw new Exception("Display disconnected.");
                if(full)ToggleFull();
                choice=target;File.WriteAllText(preference,choice);PositionWindow();Send(id,Preferences());return;
            case "fullscreen":ToggleFull();Send(id,new{full});return;
            case "escape":if(full)ToggleFull();Send(id,new{full});return;
            case "youtube":Resonance();Send(id,new{ok=true});return;
            case "localgames":
                Send(id,new{games=games.Where(item=>File.Exists(item.Value)).Select(item=>LocalGameEntry(item.Key,item.Value)).ToArray()});return;
            case "add":
                using(var dialog=new OpenFileDialog(){Filter="Games and shortcuts|*.exe;*.lnk|Game executable|*.exe|Desktop shortcut|*.lnk",Title="Choose a trusted game or desktop shortcut",CheckFileExists=true,DereferenceLinks=false}){
                    dialog.InitialDirectory=Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                    if(dialog.ShowDialog(this)!=DialogResult.OK){Send(id,new{});return;}
                    string file=dialog.FileName;
                    if(!LocalGamePath(file)||!File.Exists(file))throw new Exception("Choose a local game executable or desktop shortcut.");
                    if(file.EndsWith(".lnk",StringComparison.OrdinalIgnoreCase)&&MessageBox.Show(this,"Add this trusted Windows shortcut? Its original target and arguments will run when you press Play.\n"+file,"Sunny OS",MessageBoxButtons.YesNo)!=DialogResult.Yes){Send(id,new{});return;}
                    var existing=games.FirstOrDefault(item=>string.Equals(item.Value,file,StringComparison.OrdinalIgnoreCase));
                    if(existing.Key!=null){Send(id,LocalGameEntry(existing.Key,file));return;}
                    if(games.Count>=500)throw new Exception("Local game library is full.");
                    string token=Guid.NewGuid().ToString("N");games[token]=file;
                    try{SaveLocalGames();}catch{games.Remove(token);throw;}
                    Send(id,LocalGameEntry(token,file));return;
                }
            case "launch":
                string entry=(string)d["id"];
                if(games.ContainsKey(entry)){
                    var path=games[entry];
                    if(MessageBox.Show(this,"Launch this game?\n"+path,"Sunny OS",MessageBoxButtons.YesNo)!=DialogResult.Yes){Send(id,new{ok=false,cancelled=true});return;}
                    if(!LocalGamePath(path)||!File.Exists(path))throw new Exception("This game or shortcut is no longer available.");
                    Process.Start(new ProcessStartInfo(path){UseShellExecute=path.EndsWith(".lnk",StringComparison.OrdinalIgnoreCase),WorkingDirectory=Path.GetDirectoryName(path)});
                    Send(id,new{ok=true});return;
                }
                break;
            case "updatequit":Send(id,new{ok=true});BeginInvoke((Action)(()=>Close()));return;
            case "updates":{
                string op=(string)d["op"];
                if(op=="local"||op=="connect"){
                    bool local=op=="local";
                    using(var pick=new OpenFileDialog{Filter=local?"SUNNY release|*.zip":"Publisher configuration|*.json",RestoreDirectory=true}){
                        if(pick.ShowDialog(this)!=DialogResult.OK){Send(id,new{cancelled=true});return;}
                        d["path"]=pick.FileName;
                    }
                    raw=json.Serialize(msg);
                }
                if(op=="online"||op=="local"||op=="rollback"||op=="connect"){
                    string prompt=op=="connect"?"Trust this publisher for future updates? Only accept a file received from a trusted source.":
                        op=="rollback"?"Restore the last saved program files and restart SUNNY?":
                        op=="local"?"Only install a ZIP and checksum received from a trusted source. Build and restart SUNNY?":
                        "Install the verified release and restart SUNNY?";
                    if(MessageBox.Show(this,prompt,"SUNNY Update Center",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes){Send(id,new{cancelled=true});return;}
                }
                break;
            }
            case "gameartsource":
                Uri artSource;
                if(!Uri.TryCreate((string)d["url"],UriKind.Absolute,out artSource)||artSource.Scheme!="https"||!artSource.IsDefaultPort||!string.IsNullOrEmpty(artSource.UserInfo)||
                    !new[]{"www.gog.com","en.wikipedia.org","bnetproduct-a.akamaihd.net","store.steampowered.com","www.steamgriddb.com","gamesdb.launchbox-app.com","commons.wikimedia.org"}.Contains(artSource.Host))
                    throw new Exception("Artwork source unavailable.");
                External(artSource.AbsoluteUri);Send(id,new{ok=true});return;
            case "linksearch":
                string query=((string)d["query"]).Trim();
                if(query.Length==0||query.Length>240||voiceBusy||!players.ContainsKey("Music")||players["Music"].CoreWebView2==null)
                    throw new Exception(voiceBusy?"Wait for your previous request.":"Open YouTube Music in SUNNY first.");
                StopListening();voiceBusy=true;voiceSerial++;
                VoiceSearch(query,voiceSerial);
                Send(id,new{status="Searching for "+query});return;
            case "phonelink":case "discover":case "artsearch":case "artfallback":case "cover":case "music":case "stats":case "games":case "scan":case "apply":case "media":case "drive":case "storage":break;
            default:throw new Exception("Unknown control.");
            }
            EnsureWorker();
            worker.StandardInput.WriteLine(System.Text.RegularExpressions.Regex.Replace(raw,@"[^\u0000-\u007F]",m=>"\\u"+((int)m.Value[0]).ToString("x4")));worker.StandardInput.Flush();
        }catch(Exception ex){Send(id,new{error=ex.GetBaseException().Message});}
    }
}




