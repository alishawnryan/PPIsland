using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Net.Http;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Windows.Devices.Geolocation;

internal sealed class Weather : IDisposable {
    readonly HttpClient http=new HttpClient(new HttpClientHandler{UseCookies=false,AllowAutoRedirect=false}){
        Timeout=TimeSpan.FromSeconds(10),MaxResponseContentBufferSize=128*1024
    };
    readonly Action<object> send;
    int revision;
    public Weather(Action<object> target){send=target;}
    sealed class WeatherError:Exception { public WeatherError(string note):base(note){} }
    async Task<Dictionary<string,object>> Fetch(string url){
        var data=await http.GetStringAsync(url);
        return new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(data);
    }
    static string Number(double value){
        return Math.Round(value,1).ToString("0.0",CultureInfo.InvariantCulture);
    }
    static string Label(int code,bool day){
        if(code==0)return day?"晴":"晴夜";
        if(code==1)return "少云";
        if(code==2)return "多云";
        if(code==3)return "阴";
        if(code==45||code==48)return "雾";
        if(code>=95)return "雷雨";
        if(code==85||code==86)return "阵雪";
        if(code>=80)return "阵雨";
        if(code>=71)return "雪";
        if(code>=66)return "冻雨";
        if(code>=61)return "雨";
        if(code>=51)return "毛毛雨";
        return "当地天气";
    }
    public async Task Query(int request,bool auto,string query,bool ask){
        int version=++revision;
        try{
            double lat,lon;
            string label="本地天气";
            if(auto){
                try{
                    if(ask&&await Geolocator.RequestAccessAsync()!=GeolocationAccessStatus.Allowed)
                        throw new WeatherError("请在 Windows 中允许定位，或手动输入城市。");
                    var geo=new Geolocator{DesiredAccuracy=PositionAccuracy.Default};
                    var pos=await geo.GetGeopositionAsync(TimeSpan.FromMinutes(15),TimeSpan.FromSeconds(10));
                    var point=pos.Coordinate.Point.Position;
                    lat=point.Latitude;lon=point.Longitude;
                }catch{throw new WeatherError("定位不可用，请检查 Windows 位置权限，或输入城市。");}
            }else{
                if(String.IsNullOrWhiteSpace(query)||query.Length>50)throw new WeatherError("请填写城市名。");
                var response=await Fetch("https://geocoding-api.open-meteo.com/v1/search?count=1&language=zh&format=json&name="+Uri.EscapeDataString(query));
                object rows;
                if(!response.TryGetValue("results",out rows)||!(rows is ArrayList)||((ArrayList)rows).Count==0)
                    throw new WeatherError("没找到这座城市，请尝试不带“市”的名称或英文名。");
                var city=(Dictionary<string,object>)((ArrayList)rows)[0];
                lat=Convert.ToDouble(city["latitude"]);lon=Convert.ToDouble(city["longitude"]);
                label=(string)city["name"];
            }
            if(version!=revision)return;
            var report=await Fetch("https://api.open-meteo.com/v1/forecast?latitude="+Number(lat)+"&longitude="+Number(lon)
                +"&current=temperature_2m,weather_code,is_day&timezone=auto");
            if(version!=revision)return;
            var now=(Dictionary<string,object>)report["current"];
            var condition=Label(Convert.ToInt32(now["weather_code"]),Convert.ToInt32(now["is_day"])==1);
            send(new{type="weatherResult",request,auto,query,label,condition,celsius=Convert.ToDouble(now["temperature_2m"]),zone=report["timezone"]});
        }catch(Exception ex){
            if(version==revision)send(new{type="weatherResult",request,error=ex is WeatherError?ex.Message:"天气服务暂时无法连接，请稍后重试。"});
        }
    }
    public void Cancel(){revision++;http.CancelPendingRequests();}
    public void Dispose(){revision++;http.Dispose();}
}
