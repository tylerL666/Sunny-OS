using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using System.Media;
using System.Linq;

partial class Sunny {
    string micName="";
    int micDb=0;
    bool sampling;
    MicStream micStream;
    void SelectMic(Dictionary<string,object> data){
        if(data.ContainsKey("micName"))micName=Convert.ToString(data["micName"]);
        if(data.ContainsKey("micDb"))micDb=Math.Max(0,Math.Min(18,Convert.ToInt32(data["micDb"])));
    }
    async void SampleMic(int id){
        if(sampling||voiceMode!="off"||voiceBusy){Send(id,new{error="Turn voice off first."});return;}
        sampling=true;
        string selected=micName;int boost=micDb;
        try{
            string feedback=await Task.Run(()=>{
                byte[] pcm=new byte[96000];int offset=0;int peak=0;
                using(var input=new MicStream(selected,boost)){
                    while(offset<pcm.Length){
                        int n=input.Read(pcm,offset,Math.Min(1600,pcm.Length-offset));
                        if(n==0)throw new IOException("Input stopped. Reconnect the mic and rescan.");
                        offset+=n;
                    }
                }
                for(int i=0;i<pcm.Length;i+=2)peak=Math.Max(peak,Math.Abs((int)BitConverter.ToInt16(pcm,i)));
                using(var wave=new MemoryStream()){
                    var writer=new BinaryWriter(wave);
                    writer.Write(0x46464952);writer.Write(36+pcm.Length);writer.Write(0x45564157);
                    writer.Write(0x20746d66);writer.Write(16);writer.Write((short)1);writer.Write((short)1);
                    writer.Write(16000);writer.Write(32000);writer.Write((short)2);writer.Write((short)16);
                    writer.Write(0x61746164);writer.Write(pcm.Length);writer.Write(pcm);writer.Flush();wave.Position=0;
                    using(var player=new SoundPlayer(wave)){player.PlaySync();}
                }
                return "Peak "+Math.Round(peak*100.0/32768)+"% · "+(peak<1600?"Very quiet. Check the selected mic and gain.":peak>32000?"Near clipping. Lower gain.":"Listen for clear words without distortion.");
            });
            if(!closed)Send(id,new{feedback});
        }catch(Exception ex){if(!closed)Send(id,new{error=ex.GetBaseException().Message});}
        finally{sampling=false;}
    }
    // Windows multimedia capture. Buffers stay allocated until the driver releases them.
    sealed class MicStream:Stream {
        [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
        struct Caps {
            public ushort manufacturer,product;
            public uint version;
            [MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)] public string name;
            public uint formats;
            public ushort channels,reserved;
        }
        [StructLayout(LayoutKind.Sequential,Pack=2)]
        struct Format {
            public ushort type,channels;public uint rate,bytes;public ushort align,bits,extra;
        }
        [StructLayout(LayoutKind.Sequential)]
        struct Header {
            public IntPtr data;public uint size,recorded;public UIntPtr user;
            public uint flags,loops;public IntPtr next;public UIntPtr reserved;
        }
        [DllImport("winmm.dll")] static extern uint waveInGetNumDevs();
        [DllImport("winmm.dll",CharSet=CharSet.Unicode,ExactSpelling=true)] static extern uint waveInGetDevCapsW(UIntPtr index,out Caps caps,uint size);
        [DllImport("winmm.dll")] static extern uint waveInOpen(out IntPtr h,uint index,ref Format fmt,IntPtr cb,IntPtr ctx,uint flags);
        [DllImport("winmm.dll")] static extern uint waveInPrepareHeader(IntPtr h,IntPtr header,uint size);
        [DllImport("winmm.dll")] static extern uint waveInUnprepareHeader(IntPtr h,IntPtr header,uint size);
        [DllImport("winmm.dll")] static extern uint waveInAddBuffer(IntPtr h,IntPtr header,uint size);
        [DllImport("winmm.dll")] static extern uint waveInStart(IntPtr h);
        [DllImport("winmm.dll")] static extern uint waveInReset(IntPtr h);
        [DllImport("winmm.dll")] static extern uint waveInClose(IntPtr h);
        static readonly uint headerSize=(uint)Marshal.SizeOf(typeof(Header));
        readonly object sync=new object();
        readonly List<IntPtr> slots=new List<IntPtr>();
        readonly byte[] frame=new byte[1600];
        readonly double gain;
        int slot,pos,end;
        long bytesRead;
        public Action<int> ReportLevel;
        IntPtr handle;
        volatile bool stopped;
        public static Dictionary<string,uint> Devices(){
            var names=new Dictionary<string,uint>();
            for(uint i=0;i<waveInGetNumDevs();i++){
                Caps caps;
                if(waveInGetDevCapsW(new UIntPtr(i),out caps,(uint)Marshal.SizeOf(typeof(Caps)))!=0||String.IsNullOrWhiteSpace(caps.name))continue;
                string label=caps.name;int count=1;
                while(names.ContainsKey(label))label=caps.name+" ("+(++count)+")";
                names[label]=i;
            }
            return names;
        }
        static void Check(uint code){if(code!=0)throw new IOException("Windows audio input error "+code+". Check mic access, close exclusive audio apps or choose Windows default.");}
        public MicStream(string name,int db){
            gain=Math.Pow(10,db/20.0);
            uint index=UInt32.MaxValue;
            if(name.Length>0&&!Devices().TryGetValue(name,out index))throw new IOException("Selected mic disconnected. Scan microphones again.");
            var fmt=new Format{type=1,channels=1,rate=16000,bytes=32000,align=2,bits=16};
            try{
                Check(waveInOpen(out handle,index,ref fmt,IntPtr.Zero,IntPtr.Zero,0));
                for(int i=0;i<12;i++){
                    var ptr=Marshal.AllocHGlobal((int)headerSize+frame.Length);
                    var hdr=new Header{size=(uint)frame.Length,data=IntPtr.Add(ptr,(int)headerSize)};
                    Marshal.StructureToPtr(hdr,ptr,false);
                    uint err=waveInPrepareHeader(handle,ptr,headerSize);
                    if(err!=0){Marshal.FreeHGlobal(ptr);Check(err);}
                    slots.Add(ptr);Check(waveInAddBuffer(handle,ptr,headerSize));
                }
                Check(waveInStart(handle));
            }catch{Dispose();throw;}
        }
        public override int Read(byte[] buffer,int offset,int count){
            int total=0;
            while(total<count&&!stopped){
                int n=ReadFrame(buffer,offset+total,count-total);
                if(n<=0)break;
                total+=n;
            }
            Interlocked.Add(ref bytesRead,total);
            return total;
        }
        int ReadFrame(byte[] buffer,int offset,int count){
            var limit=DateTime.UtcNow.AddSeconds(3);
            while(!stopped&&DateTime.UtcNow<limit){
                lock(sync){
                    if(stopped)return 0;
                    if(pos>=end){
                        var ptr=slots[slot];
                        var hdr=(Header)Marshal.PtrToStructure(ptr,typeof(Header));
                        if((hdr.flags&1)!=0){
                            pos=0;end=Math.Min(frame.Length,(int)hdr.recorded)&~1;
                            Marshal.Copy(hdr.data,frame,0,end);
                            if(waveInAddBuffer(handle,ptr,headerSize)!=0)return 0;
                            slot=(slot+1)%slots.Count;
                            if(gain>1){
                                for(int i=0;i<end;i+=2){
                                    double n=BitConverter.ToInt16(frame,i)*gain;
                                    double a=Math.Abs(n);
                                    if(a>26000)n=Math.Sign(n)*(26000+6760*Math.Tanh((a-26000)/6760));
                                    short v=(short)n;frame[i]=(byte)(v&255);frame[i+1]=(byte)(v>>8);
                                }
                            }
                            if(ReportLevel!=null){
                                int magnitude=0;
                                for(int j=0;j<end;j+=2)magnitude=Math.Max(magnitude,Math.Abs((int)BitConverter.ToInt16(frame,j)));
                                ReportLevel((int)Math.Round(magnitude*100.0/32768));
                            }
                        }
                    }
                    if(pos<end){
                        int amount=Math.Min(count,end-pos);
                        Buffer.BlockCopy(frame,pos,buffer,offset,amount);pos+=amount;return amount;
                    }
                }
                Thread.Sleep(8);
            }
            return 0;
        }
        protected override void Dispose(bool disposing){
            stopped=true;
            lock(sync){
                if(handle!=IntPtr.Zero){
                    waveInReset(handle);
                    foreach(var ptr in slots)if(waveInUnprepareHeader(handle,ptr,headerSize)==0)Marshal.FreeHGlobal(ptr);
                    slots.Clear();waveInClose(handle);handle=IntPtr.Zero;
                }
            }
            base.Dispose(disposing);
        }
        public override bool CanRead{get{return true;}}
        public override bool CanSeek{get{return false;}}
        public override bool CanWrite{get{return false;}}
        public override long Length{get{return Int64.MaxValue;}}
        public override long Position{get{return Interlocked.Read(ref bytesRead);}set{if(value!=Position)throw new NotSupportedException();}}
        public override void Flush(){}
        public override long Seek(long a,SeekOrigin b){
            long current=Position;
            if((b==SeekOrigin.Current&&a==0)||(b==SeekOrigin.Begin&&a==current))return current;
            throw new NotSupportedException();
        }
        public override void SetLength(long a){throw new NotSupportedException();}
        public override void Write(byte[] a,int b,int c){throw new NotSupportedException();}
    }
}
