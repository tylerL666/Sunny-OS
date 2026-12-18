using System;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.WinForms;
#if SPEECH
using System.Speech.Recognition;
#endif

partial class Sunny {
    const int voiceKey=0x534e;
    [DllImport("user32.dll",SetLastError=true)] static extern bool RegisterHotKey(IntPtr h,int id,uint mods,uint key);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h,int id);
    string voiceMode="off",voiceState="Microphone off";
    int voiceSerial,voicePeak;
    string voiceRetry="";
    bool voiceCheck;
    float wakeThreshold=.62f;
    bool voiceBusy,voiceRegistered;
    WebView2 lookup;
    readonly System.Windows.Forms.Timer voiceLimit=new System.Windows.Forms.Timer{Interval=13000};
#if SPEECH
    SpeechRecognitionEngine listener;
    RecognizerInfo english;
#endif
    readonly System.Collections.Generic.Dictionary<string,string> spoken=new System.Collections.Generic.Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
    void ReadVoicePhrases(System.Collections.Generic.Dictionary<string,object> data){
        if(!data.ContainsKey("phrases"))return;
        var list=json.Deserialize<System.Collections.Generic.Dictionary<string,string>>((string)data["phrases"]);
        if(list==null||list.Count>270)throw new Exception("Too many phrases.");
        spoken.Clear();
        foreach(var entry in list){
            if(Regex.IsMatch(entry.Key,@"^[a-z0-9][a-z0-9 ']{0,79}$")&&Regex.IsMatch(entry.Value,@"^(wake|pause|resume|next|prev|restart|up|down|silence|sound|cancel|song|forward|backward|shuffle|ordered|now|mix)$"))
                spoken[entry.Key]=entry.Value;
        }
    }
    void VoiceStatus(string msg){
        voiceState=msg;
        if(closed||view==null||view.CoreWebView2==null)return;
        try{view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new{voice=true,mode=voiceMode,status=msg,checking=voiceCheck}));}catch{}
    }
    void Meter(int level){
        if(closed||view==null||view.CoreWebView2==null)return;
        try{view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new{micLevel=level}));}catch{}
    }
    void StopListening(){
        voiceLimit.Stop();
        Meter(0);
#if SPEECH
        var old=listener;listener=null;
        if(micStream!=null){micStream.Dispose();micStream=null;}
        if(old!=null){try{old.RecognizeAsyncCancel();}catch{}try{old.Dispose();}catch{}}
#endif
    }
    void StopVoice(){
        voiceSerial++;voiceBusy=false;voiceCheck=false;StopListening();
        if(voiceRegistered&&IsHandleCreated)UnregisterHotKey(Handle,voiceKey);
        voiceRegistered=false;
        if(lookup!=null){lookup.Dispose();lookup=null;}
        voiceMode="off";
    }
    void VoiceInit(){
        voiceLimit.Tick+=(s,e)=>{if(voiceBusy)VoiceDone(voiceRetry.Length>0 ? voiceRetry : voicePeak==0?"No audio detected. Check Yeti mute, Windows input and microphone access.":voicePeak<6?"Very low input. Check Yeti gain and Windows input volume.":"Sound detected, but no clear words. Try again closer to the mic.");};
        HandleDestroyed+=(s,e)=>{voiceRegistered=false;};
        HandleCreated+=(s,e)=>{
            if(voiceMode=="keys"&&!closed&&!RegisterVoiceKey()){StopVoice();VoiceStatus("Shortcut unavailable. Try another key.");}
        };
    }
    uint voiceLetter=0x4D;
    bool RegisterVoiceKey(){return voiceRegistered=RegisterHotKey(Handle,voiceKey,0x4002,voiceLetter);}
    protected override void WndProc(ref Message m){
        if(m.Msg==0x0312 && m.WParam.ToInt32()==voiceKey && voiceMode=="keys"){
            BeginInvoke((Action)(()=>{if(!closed&&voiceMode=="keys")VoiceStart();}));return;
        }
        base.WndProc(ref m);
    }
    void VoiceMode(string mode,string letter,bool sensitive){
        wakeThreshold=sensitive ? .46f : .62f;
        StopVoice();
        if(mode=="off"){VoiceStatus("Microphone off");return;}
#if SPEECH
        try{
            english=SpeechRecognitionEngine.InstalledRecognizers().Where(x=>x.Culture.TwoLetterISOLanguageName=="en").OrderByDescending(x=>x.Culture.Name=="en-US").FirstOrDefault();
            if(english==null){VoiceStatus("Install an English Windows speech recognition language first.");return;}
            voiceLetter=letter=="J"?0x4Au:letter=="B"?0x42u:0x4Du;
            if(mode=="keys"){
                if(!RegisterVoiceKey()){VoiceStatus("Shortcut in use. Choose another key.");return;}
                voiceMode=mode;VoiceStatus("Ready · Ctrl + "+(char)voiceLetter+" · microphone off");
            }else if(mode=="check"){voiceMode=mode;}else if(mode=="wake"){
                voiceMode=mode;Listen(true);
            }
        }catch{StopVoice();VoiceStatus("Windows speech recognition is unavailable.");}
#else
        VoiceStatus("Windows System.Speech is missing. Install .NET Framework 4.8 with Windows speech support.");
#endif
    }
    void VoiceDone(string msg){
        if(voiceMode=="check")voiceMode="off";
        voiceSerial++;voiceBusy=false;voiceCheck=false;StopListening();
        if(lookup!=null){lookup.Dispose();lookup=null;}
        if(voiceMode=="wake"&&!closed){Listen(true);if(voiceMode=="off")return;}
        VoiceStatus(msg+(voiceMode=="wake"?" · Listening for Hey Sunny or Okay Sunny":" · microphone off"));
    }
    void MicCheck(){
        if(voiceBusy){VoiceDone("Cancelled");return;}
        if(voiceMode=="off"){
            VoiceMode("check","M",false);
            if(voiceMode!="check")return;
        }
        voiceCheck=true;voiceBusy=true;voiceSerial++;StopListening();Listen(false);
    }
    void VoiceStart(){
        if(voiceMode=="off"){VoiceStatus("Choose a voice mode first.");return;}
        if(voiceBusy){VoiceDone("Cancelled");return;}
        if(!players.ContainsKey("Music")||players["Music"].CoreWebView2==null){
            VoiceStatus("Open YouTube Music once before using voice."+(voiceMode=="wake"?" · Listening for Hey Sunny or Okay Sunny":""));
            System.Media.SystemSounds.Exclamation.Play();return;
        }
        voiceBusy=true;voiceSerial++;StopListening();Listen(false);
    }
    void Listen(bool wake){
#if SPEECH
        try{
            var rec=new SpeechRecognitionEngine(english);listener=rec;
            voicePeak=0;voiceRetry="";
            DateTime nextLevel=DateTime.MinValue;
            rec.AudioLevelUpdated+=(sender,args)=>{
                if(micName.Length!=0||micDb!=0)return;
                int level=args.AudioLevel;
                if(DateTime.UtcNow<nextLevel)return;
                nextLevel=DateTime.UtcNow.AddMilliseconds(85);
                OnVoiceThread(()=>{if(rec==listener){voicePeak=Math.Max(voicePeak,level);Meter(level);}});
            };
            if(wake){
                var grammar=new GrammarBuilder();grammar.Culture=english.Culture;var triggers=spoken.Where(pair=>pair.Value=="wake").Select(pair=>pair.Key).ToArray();
                grammar.Append(triggers.Length>0?new Choices(triggers):new Choices("Hey Sunny","Okay Sunny"));
                rec.LoadGrammar(new Grammar(grammar));
                rec.SpeechRecognized+=(s,e)=>{
                    if(closed)return;
                    if(e.Result.Confidence<wakeThreshold){
                        OnVoiceThread(()=>{if(rec==listener)VoiceStatus("Weak wake phrase · try Sensitive or say Hey Sunny again");});
                        return;
                    }
                    OnVoiceThread(()=>{if(rec==listener&&!voiceBusy)VoiceStart();});
                };
            }else{
                rec.LoadGrammar(new DictationGrammar());
                var fixedPhrases=spoken.Where(pair=>voiceCheck||pair.Value!="wake").Select(pair=>pair.Key).ToArray();
                if(fixedPhrases.Length>0){
                    var rules=new GrammarBuilder();rules.Culture=english.Culture;
                    rules.Append(new Choices(fixedPhrases));
                    rec.LoadGrammar(new Grammar(rules));
                }
                rec.EndSilenceTimeout=TimeSpan.FromMilliseconds(900);
                rec.EndSilenceTimeoutAmbiguous=TimeSpan.FromMilliseconds(1200);
                rec.SpeechRecognitionRejected+=(sender,args)=>{
                    string guess=args.Result==null?"":args.Result.Text;
                    OnVoiceThread(()=>{
                        if(rec!=listener||!voiceBusy)return;
                        if(voiceCheck&&!String.IsNullOrWhiteSpace(guess)){
                            view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new{practiceHeard=guess,scorePercent=0,rejected=true}));
                            VoiceDone("Mic test · uncertain guess: "+guess+" · peak "+voicePeak+"%");return;
                        }
                        VoiceStatus("No words recognized · say a short phrase again");
                    });
                };
                rec.SpeechRecognized+=(sender,args)=>{
                    string heard=(args.Result.Text??"").Trim();
                    float score=args.Result.Confidence;
                    OnVoiceThread(()=>{
                        if(rec!=listener||!voiceBusy)return;
                        if(heard.Length==0){VoiceStatus("No words recognized · please repeat");return;}
                        string details=heard+" · confidence "+Math.Round(score*100)+"%";
                        if(voiceCheck){
                            view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new{practiceHeard=heard,scorePercent=(int)Math.Round(score*100),rejected=false}));
                            VoiceDone("Mic test heard: "+details+" · peak "+voicePeak+"%");return;
                        }
                        heard=Regex.Replace(heard,@"^(?:(?:hey|okay) (?:sunny|sonny)[, ]+)?(?:(?:can|could|would) you )?(?:please )?","",RegexOptions.IgnoreCase);
                        heard=Regex.Replace(heard,@"(?: on you ?tube music| please)[.!?]*$","",RegexOptions.IgnoreCase);
                        string intent;
                        string phrase=Regex.Replace(heard.ToLowerInvariant(),@"[^a-z0-9 ']+"," ").Trim();
                        phrase=Regex.Replace(phrase,@"\s+"," ");
                        if(spoken.TryGetValue(phrase,out intent)&&intent!="song"){
                            if(intent=="wake"){VoiceStatus("Ready · say a music command");return;}
                            if(intent=="cancel"){VoiceDone("Cancelled");return;}
                            if(score<.30f){voiceRetry="Please repeat · "+details;VoiceStatus(voiceRetry);return;}
                            if(intent=="mix"){StopListening();VoiceSearch("your music",voiceSerial,true);return;}
                            if(intent=="now"){StopListening();AnnounceTrack(voiceSerial);return;}
                            view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new{voiceCommand=intent}));
                            VoiceDone("Requested · "+heard);return;
                        }
                        if(Regex.IsMatch(heard,@"^(?:hey|okay) (?:sunny|sonny)[.!?, ]*$",RegexOptions.IgnoreCase)){
                            VoiceStatus("Ready · say Play followed by the song name");return;
                        }
                        bool request=Regex.IsMatch(heard,@"^(?:please )?(?:play|put on|listen to)\s+\w",RegexOptions.IgnoreCase);
                        float minimum=request ? .15f : .30f;
                        if(score<minimum){
                            voiceRetry="Heard: "+details+" · repeat with Play and the song title";
                            VoiceStatus(voiceRetry);return;
                        }
                        StopListening();VoiceSearch(heard,voiceSerial);
                    });
                };
            }
            rec.RecognizeCompleted+=(s,e)=>OnVoiceThread(()=>{
                if(rec!=listener)return;
                StopVoice();VoiceStatus("Speech stopped. Check Windows input and re-enable voice.");
            });
            if(micName.Length==0&&micDb==0)rec.SetInputToDefaultAudioDevice();
            else{
                micStream=new MicStream(micName,micDb);
                micStream.ReportLevel=sampleLevel=>{
                    if(DateTime.UtcNow<nextLevel)return;
                    nextLevel=DateTime.UtcNow.AddMilliseconds(85);
                    OnVoiceThread(()=>{if(rec==listener){voicePeak=Math.Max(voicePeak,sampleLevel);Meter(sampleLevel);}});
                };
                rec.SetInputToAudioStream(micStream,new System.Speech.AudioFormat.SpeechAudioFormatInfo(16000,System.Speech.AudioFormat.AudioBitsPerSample.Sixteen,System.Speech.AudioFormat.AudioChannel.Mono));
            }
            rec.RecognizeAsync(RecognizeMode.Multiple);
            if(wake)VoiceStatus("Microphone active · Listening for Hey Sunny or Okay Sunny");
            else{
                voiceLimit.Start();
                VoiceStatus(voiceCheck?"Mic test · say a short sentence now":"Listening for a music command…");
                if(!voiceCheck)System.Media.SystemSounds.Asterisk.Play();
            }
        }catch(Exception problem){StopVoice();VoiceStatus("Input unavailable · "+problem.GetBaseException().Message+" · Try Windows default at +0 dB.");}
#endif
    }
    void OnVoiceThread(Action action){
        try{if(!closed&&IsHandleCreated)BeginInvoke((Action)(()=>{if(!closed)action();}));}catch(InvalidOperationException){}
    }
    async void AnnounceTrack(int serial){
        string summary="No current track";
        try{
            var core=players["Music"].CoreWebView2;
            string raw=await core.ExecuteScriptAsync(@"(()=>{if(location.origin!=='https://music.youtube.com')return '';const m=navigator.mediaSession?.metadata;return m?.title?m.title+(m.artist?' by '+m.artist:''):''})()");
            if(closed||voiceSerial!=serial)return;
            var text=json.Deserialize<string>(raw);
            if(!String.IsNullOrWhiteSpace(text)){
                summary=text.Substring(0,Math.Min(150,text.Length));
                VoiceStatus(summary);
#if SPEECH
                await Task.Run(()=>{using(var synth=new System.Speech.Synthesis.SpeechSynthesizer()){synth.Speak(summary);}});
#endif
            }
        }catch{}
        if(!closed&&voiceSerial==serial)VoiceDone(summary);
    }
    async void VoiceSearch(string words,int serial,bool personal=false){
        string q=Regex.Replace(words.Trim(),@"^(?:(?:hey|okay) (?:sunny|sonny)[ ,]+)?(?:please )?(?:play|put on|listen to)\s+","",RegexOptions.IgnoreCase).Trim(' ','.','?','!');
        string kind=personal?"mix":"song";
        var typed=Regex.Match(q,@"^(?:the |a |my )?(album|playlist|play list|song|track|artist)\s+(.+)$",RegexOptions.IgnoreCase);
        if(typed.Success){
            kind=typed.Groups[1].Value.ToLowerInvariant().Replace(" ","");q=typed.Groups[2].Value;
            if(kind=="track")kind="song";
        }else if(Regex.IsMatch(q,@"^(?:(?:some |any )?(?:music|songs)|something|anything) (by|from) ",RegexOptions.IgnoreCase)){
            kind="artist";q=Regex.Replace(q,@"^.*? (by|from) ","",RegexOptions.IgnoreCase);
        }else if(Regex.IsMatch(q,@"^some ",RegexOptions.IgnoreCase)){
            kind="artist";q=q.Substring(5);
        }else if(q.EndsWith(" playlist",StringComparison.OrdinalIgnoreCase)){
            kind="playlist";q=q.Substring(0,q.Length-9).Trim();
        }
        if(q.Length<1||q.Length>160||Regex.IsMatch(q,@"^(cancel|never mind|nevermind|stop|play)$",RegexOptions.IgnoreCase)){
            VoiceDone("Cancelled");return;
        }
        try{
            WebView2 music=players["Music"];
            var core=music.CoreWebView2;
            if(new Uri(core.Source).GetLeftPart(UriPartial.Authority)!="https://music.youtube.com"){VoiceDone("Sign in to YouTube Music first");return;}
            VoiceStatus("Searching for "+q);
            var search=new WebView2{Visible=false,Width=1100,Height=740,TabStop=false};
            lookup=search;Controls.Add(search);
            var setup=search.EnsureCoreWebView2Async(core.Environment);
            if(await Task.WhenAny(setup,Task.Delay(8000))!=setup){
                if(!closed&&serial==voiceSerial)VoiceDone("Music search timed out");return;
            }
            await setup;
            if(closed||serial!=voiceSerial)return;
            var browser=search.CoreWebView2;
            browser.Settings.IsWebMessageEnabled=false;browser.Settings.AreHostObjectsAllowed=false;
            browser.NewWindowRequested+=(sender,e)=>{e.Handled=true;};
            browser.PermissionRequested+=(sender,e)=>{e.State=Microsoft.Web.WebView2.Core.CoreWebView2PermissionState.Deny;};
            browser.Navigate(personal?musicHome:"https://music.youtube.com/search?q="+Uri.EscapeDataString(Regex.Replace(q,@"\s+by\s+"," ",RegexOptions.IgnoreCase)));
            string matcher=File.ReadAllText(Path.Combine(folder,"source","VoiceMatch.js"));
            string prefix=matcher+"("+json.Serialize(q)+","+json.Serialize(kind)+",";
            string js=prefix+"false)";
            bool opened=false;
            for(int i=0;i<36;i++){
                await Task.Delay(350);
                if(closed||serial!=voiceSerial)return;
                string raw=await browser.ExecuteScriptAsync(js);
                if(closed||serial!=voiceSerial)return;
                if(String.IsNullOrWhiteSpace(raw)||raw=="null")continue;
                string found=json.Deserialize<string>(raw);
                if(String.IsNullOrEmpty(found))continue;
                if(!opened&&Regex.IsMatch(found,@"^/(?:playlist\?list=[A-Za-z0-9_-]{2,180}|(?:browse|channel)/[A-Za-z0-9_-]{2,180})$")){
                    opened=true;js=prefix+"true)";browser.Navigate("https://music.youtube.com"+found);continue;
                }
                if(!Regex.IsMatch(found,@"^[A-Za-z0-9_-]{11}(?:&list=[A-Za-z0-9_-]{2,180})?$"))continue;
                if(music.IsDisposed||new Uri(core.Source).GetLeftPart(UriPartial.Authority)!="https://music.youtube.com")break;
                string videoId=found.Substring(0,11);
                core.Navigate("https://music.youtube.com/watch?v="+found);
                string start=@"(()=>{if(location.origin!=='https://music.youtube.com'||new URL(location.href).searchParams.get('v')!=="+json.Serialize(videoId)+@")return false;
                  const el=document.querySelector('video,audio');
                  if(!el||el.readyState<1)return false;
                  if(el.paused){el.play().catch(()=>{});return false}return true})()";
                for(int n=0;n<10;n++){
                    await Task.Delay(500);
                    if(closed||serial!=voiceSerial)return;
                    string started=await core.ExecuteScriptAsync(start);
                    if(closed||serial!=voiceSerial)return;
                    if(started=="true"){VoiceDone("Playing "+q);return;}
                }
                VoiceDone("Requested "+q+" · playback not confirmed");return;
            }
            VoiceDone(personal?"No personal mix found. Check your YouTube Music Home and sign-in.":"No playable match for "+q);System.Media.SystemSounds.Exclamation.Play();
        }catch{if(!closed&&serial==voiceSerial)VoiceDone("Search unavailable. Check YouTube Music and try again.");}
    }
}
