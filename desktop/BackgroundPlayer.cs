using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Threading.Tasks;
using Windows.Media.Control;
using Session=Windows.Media.Control.GlobalSystemMediaTransportControlsSession;

internal static class BackgroundPlayer {
    static bool CloudMusic(string id){
        string app=(id??"").Replace('/','\\').Split('\\').Last();
        return app.Equals("cloudmusic.exe",StringComparison.OrdinalIgnoreCase)||
            app.Equals("cloudmusic",StringComparison.OrdinalIgnoreCase)||
            app.Equals("Netease.CloudMusic",StringComparison.OrdinalIgnoreCase)||
            app.StartsWith("Netease.CloudMusic_",StringComparison.OrdinalIgnoreCase);
    }
    // Scope commands to NetEase. Never send global media keys to an arbitrary player.
    public static async Task<bool> TryPlay(bool start,bool check,string title){
        try{
            var sessions=await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();
            var targets=sessions.GetSessions().Where(s=>CloudMusic(s.SourceAppUserModelId)).ToArray();
            if(targets.Length!=1)return false;
            Session player=targets[0];
            if(!String.IsNullOrEmpty(title)){
                var meta=await player.TryGetMediaPropertiesAsync();
                if(meta==null||String.IsNullOrWhiteSpace(meta.Title)||!title.StartsWith(meta.Title+" - ",StringComparison.OrdinalIgnoreCase))return false;
            }
            var info=player.GetPlaybackInfo();
            if(info==null||info.Controls==null||!(start?info.Controls.IsPlayEnabled:info.Controls.IsPauseEnabled))return false;
            if(check)return true;
            return start?await player.TryPlayAsync():await player.TryPauseAsync();
        }catch{return false;}
    }
}
