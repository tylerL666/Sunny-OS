using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

partial class Sunny {
    [StructLayout(LayoutKind.Sequential)] struct MirrorRect { public int x,y,right,bottom; }
    [StructLayout(LayoutKind.Sequential)] struct ThumbProperties {
        public uint flags;
        public MirrorRect destination,source;
        public byte opacity;
        [MarshalAs(UnmanagedType.Bool)] public bool visible;
        [MarshalAs(UnmanagedType.Bool)] public bool clientOnly;
    }
    delegate bool WindowVisitor(IntPtr window,IntPtr arg);
    [DllImport("user32.dll")] static extern bool EnumWindows(WindowVisitor visitor,IntPtr arg);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out int pid);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window,out MirrorRect rect);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr window,StringBuilder text,int count);
    [DllImport("dwmapi.dll")] static extern int DwmRegisterThumbnail(IntPtr target,IntPtr source,out IntPtr thumb);
    [DllImport("dwmapi.dll")] static extern int DwmUpdateThumbnailProperties(IntPtr thumb,ref ThumbProperties props);
    [DllImport("dwmapi.dll")] static extern int DwmUnregisterThumbnail(IntPtr thumb);
    sealed class MirrorSurface:Form {
        protected override bool ShowWithoutActivation {get{return true;}}
        protected override CreateParams CreateParams {
            get{var cp=base.CreateParams;cp.ExStyle|=0x08000000;return cp;}
        }
        public MirrorSurface(){
            StartPosition=FormStartPosition.Manual;FormBorderStyle=FormBorderStyle.None;
            ShowInTaskbar=false;BackColor=Color.FromArgb(4,10,18);AutoScaleMode=AutoScaleMode.None;
        }
    }
    Dictionary<string,Tuple<IntPtr,int>> receiverWindows=new Dictionary<string,Tuple<IntPtr,int>>();
    MirrorSurface surface;
    IntPtr thumbnail=IntPtr.Zero,receiver=IntPtr.Zero;
    void DetachMirror(){
        if(thumbnail!=IntPtr.Zero){DwmUnregisterThumbnail(thumbnail);thumbnail=IntPtr.Zero;}
        receiver=IntPtr.Zero;
        if(surface!=null){surface.Dispose();surface=null;}
    }
    static bool ReceiverProcess(int pid){
        try{using(var p=Process.GetProcessById(pid)){
            string n=p.ProcessName.ToLowerInvariant();
            return n=="uxplay"||n=="uxplay-windows"||n=="uxplay64";
        }}catch{return false;}
    }
    object ScanMirror(){
        DetachMirror();receiverWindows.Clear();
        var items=new List<object>();
        EnumWindows((hwnd,arg)=>{
            if(!IsWindowVisible(hwnd))return true;
            int pid;GetWindowThreadProcessId(hwnd,out pid);
            if(!ReceiverProcess(pid))return true;
            MirrorRect r;
            if(!GetClientRect(hwnd,out r)||r.right<64||r.bottom<64)return true;
            var title=new StringBuilder(128);GetWindowText(hwnd,title,128);
            string key=Guid.NewGuid().ToString("N");
            receiverWindows[key]=Tuple.Create(hwnd,pid);
            items.Add(new{key,label=(title.Length>0?title.ToString():"UxPlay")+"  ·  "+r.right+" × "+r.bottom});
            return true;
        },IntPtr.Zero);
        return new{items};
    }
    object PositionMirror(Dictionary<string,object> d){
        if(!(bool)d["visible"]||WindowState==FormWindowState.Minimized||panes.Values.Any(pane=>pane.Visible)){
            DetachMirror();return new{status="Viewer hidden"};
        }
        Tuple<IntPtr,int> item;
        if(!receiverWindows.TryGetValue((string)d["key"],out item))throw new Exception("Select the receiver again.");
        int pid;GetWindowThreadProcessId(item.Item1,out pid);
        MirrorRect src;
        if(pid!=item.Item2||!ReceiverProcess(pid)||!IsWindowVisible(item.Item1)||!GetClientRect(item.Item1,out src)||src.right<=0||src.bottom<=0)
            throw new Exception("Receiver window closed. Reconnect and scan again.");
        if(IsIconic(item.Item1)){DetachMirror();return new{status="Restore the UxPlay window to resume."};}
        Func<string,int,int> px=(k,n)=>(int)Math.Round(Math.Max(0,Math.Min(1,Convert.ToDouble(d[k])))*n);
        var size=view.ClientSize;
        var area=Rectangle.FromLTRB(px("left",size.Width),px("top",size.Height),px("right",size.Width),px("bottom",size.Height));
        if(area.Width<60||area.Height<60){DetachMirror();return new{status="Scroll the viewer into view."};}
        if(receiver!=item.Item1||surface==null||surface.IsDisposed){
            DetachMirror();surface=new MirrorSurface();surface.Bounds=view.RectangleToScreen(area);surface.Show(this);
            if(DwmRegisterThumbnail(surface.Handle,item.Item1,out thumbnail)!=0)throw new Exception("Windows preview unavailable. Use the receiver window.");
            receiver=item.Item1;
        }
        var target=view.RectangleToScreen(area);
        if(surface.Bounds!=target)surface.Bounds=target;
        double fit=Math.Min((double)area.Width/src.right,(double)area.Height/src.bottom);
        int w=(int)Math.Round(src.right*fit),h=(int)Math.Round(src.bottom*fit);
        int leftOffset=(area.Width-w)/2,topOffset=(area.Height-h)/2;
        var props=new ThumbProperties{flags=1|4|8|16,opacity=255,visible=true,clientOnly=true,
            destination=new MirrorRect{x=leftOffset,y=topOffset,right=leftOffset+w,bottom=topOffset+h}};
        if(DwmUpdateThumbnailProperties(thumbnail,ref props)!=0)throw new Exception("Preview interrupted. Scan again.");
        return new{status="Viewer attached · "+src.right+" × "+src.bottom};
    }
}
