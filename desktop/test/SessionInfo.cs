using System;
using System.Linq;
using Windows.Media.Control;
class SessionInfo {
    static void Main(){
        try{
            var wait=GlobalSystemMediaTransportControlsSessionManager.RequestAsync().AsTask();
            if(!wait.Wait(2500)){Console.WriteLine("Media sessions not available");return;}
            var sessions=wait.Result.GetSessions();
            Console.WriteLine("Total sessions: "+sessions.Count);
            foreach(var s in sessions){
                string name=s.SourceAppUserModelId.ToLowerInvariant();
                if(!name.Contains("cloudmusic")&&!name.Contains("netease")&&!name.Contains("网易云"))continue;
                var c=s.GetPlaybackInfo().Controls;
                var t=s.GetTimelineProperties();
                Console.WriteLine("NetEase {0} {1} ms/{2} ms play={3} pause={4} seek={5} next={6} prev={7}",name,t.Position.TotalMilliseconds,t.EndTime.TotalMilliseconds,c.IsPlayEnabled,c.IsPauseEnabled,c.IsPlaybackPositionEnabled,c.IsNextEnabled,c.IsPreviousEnabled);
            }
        }catch(Exception e){Console.WriteLine(e.GetBaseException().Message);}
    }
}
