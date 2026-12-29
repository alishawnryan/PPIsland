using System;
using System.IO;
using System.Reflection;
using System.Diagnostics;
using System.Threading;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Input;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Threading;
using System.Windows.Shapes;
using Draw=System.Drawing;
using WPath=System.IO.Path;

[assembly: AssemblyTitle("PP 灵动岛 · 桌面版安装程序")]
[assembly: AssemblyProduct("PP 灵动岛")]
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

internal sealed class Setup:Window {
    readonly bool remove;
    readonly CheckBox desktop;
    readonly Button confirm;
    readonly Button cancel;
    readonly TextBlock status;
    readonly TextBox destination;
    bool working;
    static Brush Ink(string color){return (Brush)new BrushConverter().ConvertFromString(color);}
    static TextBlock Label(string text,double size,string color,bool bold=false){
        return new TextBlock{Text=text,Foreground=Ink(color),FontSize=size,
            FontWeight=bold?FontWeights.SemiBold:FontWeights.Normal,
            TextWrapping=TextWrapping.Wrap,VerticalAlignment=VerticalAlignment.Center};
    }
    static Button ActionButton(string name,bool primary){
        var btn=new Button{Content=name,Height=40,MinWidth=primary?148:86,FontSize=14,
            Padding=new Thickness(14,0,14,0),FontWeight=FontWeights.SemiBold,Cursor=Cursors.Hand,
            Margin=new Thickness(8,0,0,0),
            Background=Ink(primary?"#D8D4FF":"#272940"),Foreground=Ink(primary?"#191735":"#D7DBEC")};
        var skin=new ControlTemplate(typeof(Button));
        var border=new FrameworkElementFactory(typeof(Border));
        border.SetValue(Border.BackgroundProperty,new TemplateBindingExtension(Control.BackgroundProperty));
        border.SetValue(Border.PaddingProperty,new TemplateBindingExtension(Control.PaddingProperty));
        border.SetValue(Border.CornerRadiusProperty,new CornerRadius(13));
        var value=new FrameworkElementFactory(typeof(ContentPresenter));
        value.SetValue(FrameworkElement.HorizontalAlignmentProperty,HorizontalAlignment.Center);
        value.SetValue(FrameworkElement.VerticalAlignmentProperty,VerticalAlignment.Center);
        border.AppendChild(value);skin.VisualTree=border;btn.Template=skin;
        btn.MouseEnter+=(s,e)=>btn.Opacity=.84;
        btn.MouseLeave+=(s,e)=>btn.Opacity=1;
        return btn;
    }
    StackPanel BuildSheet(string heading,string caption){
        Width=486;SizeToContent=SizeToContent.Height;MaxHeight=SystemParameters.WorkArea.Height;
        WindowStyle=WindowStyle.None;AllowsTransparency=true;WindowStartupLocation=WindowStartupLocation.CenterScreen;
        ResizeMode=ResizeMode.NoResize;Background=Brushes.Transparent;
        FontFamily=new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI");UseLayoutRounding=true;
        var sheet=new Border{CornerRadius=new CornerRadius(24),BorderThickness=new Thickness(1),
            BorderBrush=Ink("#615F85"),Padding=new Thickness(29,26,29,24),
            Background=new LinearGradientBrush(Color.FromRgb(39,40,73),Color.FromRgb(15,17,33),49)};
        Content=sheet;
        var block=new StackPanel();
        sheet.Child=new ScrollViewer{Content=block,VerticalScrollBarVisibility=ScrollBarVisibility.Auto};
        var header=new DockPanel();
        using(var ico=Draw.Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location)){
            var image=new Image{Source=Imaging.CreateBitmapSourceFromHIcon(ico.Handle,Int32Rect.Empty,
                System.Windows.Media.Imaging.BitmapSizeOptions.FromEmptyOptions()),Width=54,Height=54,Margin=new Thickness(0,0,14,0)};
            RenderOptions.SetBitmapScalingMode(image,BitmapScalingMode.HighQuality);header.Children.Add(image);
        }
        var name=new StackPanel();
        name.Children.Add(Label(heading,23,"#FFFFFF",true));
        name.Children.Add(Label(caption,12,"#B8B9DA"));
        header.Children.Add(name);block.Children.Add(header);
        header.MouseLeftButtonDown+=(s,e)=>{if(e.LeftButton==MouseButtonState.Pressed)DragMove();};
        block.Children.Add(new Border{Margin=new Thickness(0,21,0,18),Height=1,Background=Ink("#24FFFFFF")});
        return block;
    }
    public Setup(bool uninstall,bool preview){
        remove=uninstall;
        bool update=Install.Installed;
        Title=remove?"卸载 PP 灵动岛":"安装 PP 灵动岛";
        var block=BuildSheet(remove?"卸载 PP 灵动岛":"PP 灵动岛","暮色   ·   Windows 11 x64   ·   体验版 "+Install.Version);
        var note=Label(remove?"将移除程序、开机自启项和快捷方式，保留本机的尺寸预设和 WebView2 用户数据。":
            "右键灵动岛，在「设置 → 通用」中选择跟随鼠标或固定屏幕。收为横线后，移入可预览，悬停两秒展开。",14,"#F1F1FF");
        note.LineHeight=24;block.Children.Add(note);
        var where=Label(remove?"已安装位置":"安装位置",12,"#B7B8D7");where.Margin=new Thickness(0,14,0,5);block.Children.Add(where);
        var line=new DockPanel{Margin=new Thickness(0,0,0,16)};
        destination=new TextBox{Text=Install.Base,Foreground=Ink("#F1F2FF"),Background=Ink("#171829"),BorderBrush=Ink("#4A4A69"),
            Height=39,VerticalContentAlignment=VerticalAlignment.Center,FontSize=12,Padding=new Thickness(9,0,9,0),
            SelectionBrush=Ink("#8D84EB"),CaretBrush=Brushes.White,IsReadOnly=remove};
        System.Windows.Automation.AutomationProperties.SetName(destination,"安装目录");
        if(!remove){
            var browse=ActionButton("浏览…",false);browse.Click+=(s,e)=>ChooseDirectory();
            DockPanel.SetDock(browse,Dock.Right);line.Children.Add(browse);
        }
        destination.BorderThickness=new Thickness(0);destination.Background=Brushes.Transparent;
        var inputFrame=new Border{Child=destination,CornerRadius=new CornerRadius(12),Background=Ink("#19192E"),BorderThickness=new Thickness(1),BorderBrush=Ink("#494961")};
        destination.GotFocus+=(s,e)=>inputFrame.BorderBrush=Ink("#B3A9EF");
        destination.LostFocus+=(s,e)=>inputFrame.BorderBrush=Ink("#494961");
        line.Children.Add(inputFrame);block.Children.Add(line);
        desktop=new CheckBox{IsChecked=Install.DesktopSelected&&(!update||File.Exists(Install.DesktopLink)),
            Content="创建桌面快捷方式",Foreground=Ink("#E2E4FE"),VerticalContentAlignment=VerticalAlignment.Center,
            FontSize=13,Cursor=Cursors.Hand,Visibility=remove?Visibility.Collapsed:Visibility.Visible};
        var template=new ControlTemplate(typeof(CheckBox));
        var wrap=new FrameworkElementFactory(typeof(StackPanel));
        wrap.SetValue(StackPanel.OrientationProperty,Orientation.Horizontal);
        var rail=new FrameworkElementFactory(typeof(Border),"toggle");
        rail.SetValue(Border.BackgroundProperty,Ink("#484961"));
        rail.SetValue(Border.CornerRadiusProperty,new CornerRadius(10));
        rail.SetValue(FrameworkElement.WidthProperty,34d);
        rail.SetValue(FrameworkElement.HeightProperty,20d);
        rail.SetValue(Border.PaddingProperty,new Thickness(3));
        var dot=new FrameworkElementFactory(typeof(Ellipse),"dot");
        dot.SetValue(FrameworkElement.WidthProperty,14d);dot.SetValue(FrameworkElement.HeightProperty,14d);
        dot.SetValue(FrameworkElement.HorizontalAlignmentProperty,HorizontalAlignment.Left);
        dot.SetValue(Shape.FillProperty,Brushes.White);
        rail.AppendChild(dot);wrap.AppendChild(rail);
        var caption=new FrameworkElementFactory(typeof(ContentPresenter));
        caption.SetValue(FrameworkElement.MarginProperty,new Thickness(10,0,0,0));
        caption.SetValue(FrameworkElement.VerticalAlignmentProperty,VerticalAlignment.Center);
        wrap.AppendChild(caption);template.VisualTree=wrap;
        var selected=new Trigger{Property=ToggleButton.IsCheckedProperty,Value=true};
        selected.Setters.Add(new Setter(Border.BackgroundProperty,Ink("#BDB3FF"),"toggle"));
        selected.Setters.Add(new Setter(Shape.FillProperty,Ink("#1B1932"),"dot"));
        selected.Setters.Add(new Setter(FrameworkElement.HorizontalAlignmentProperty,HorizontalAlignment.Right,"dot"));
        template.Triggers.Add(selected);desktop.Template=template;
        block.Children.Add(desktop);
        status=Label(remove?"如正在使用，请先从系统托盘退出。":update?"先从托盘退出旧版。仅更新程序文件，保留邮箱、待办、验证器和设置。":"可输入完整路径或浏览选择。设置和待办保存在当前用户目录。",12,"#AAAECF");
        status.Margin=new Thickness(0,12,0,20);block.Children.Add(status);
        var bottom=new StackPanel{Orientation=Orientation.Horizontal,HorizontalAlignment=HorizontalAlignment.Right};
        cancel=ActionButton("取消",false);confirm=ActionButton(remove?"确认卸载":update?"更新并启动":"安装并启动",true);
        cancel.Click+=(s,e)=>Close();cancel.IsCancel=true;
        confirm.Click+=(s,e)=>Run();
        bottom.Children.Add(cancel);bottom.Children.Add(confirm);block.Children.Add(bottom);
        Closing+=(s,e)=>{if(working)e.Cancel=true;};
        PreviewKeyDown+=(s,e)=>{if(e.Key==Key.Escape&&!working)Close();};
        if(preview){
            confirm.IsEnabled=false;
            var timeout=new DispatcherTimer{Interval=TimeSpan.FromSeconds(55)};
            timeout.Tick+=(s,e)=>{timeout.Stop();Close();};timeout.Start();
        }
    }
    // A separate modal also works for the updater, which has no setup window.
    internal Setup(bool update,Action enableStartup){
        Title="PP 灵动岛 · 开机自启";
        var block=BuildSheet("开机时启动 PP 灵动岛？",(update?"更新完成":"安装完成")+"   ·   "+Install.Version);
        var note=Label("开启后，登录当前 Windows 账户时会自动打开灵动岛。",14,"#F1F1FF");
        note.LineHeight=24;block.Children.Add(note);
        status=Label("本次会正常启动。稍后可在「设置 → 通用 → 开机自启」中修改。",12,"#B8B9DA");
        status.Margin=new Thickness(0,8,0,22);block.Children.Add(status);
        var buttons=new UniformGrid{Columns=2};
        cancel=ActionButton("暂不开启",false);
        cancel.Margin=new Thickness(0,0,4,0);
        cancel.IsCancel=true;
        confirm=ActionButton("允许自启",true);
        confirm.Margin=new Thickness(4,0,0,0);
        cancel.Click+=(s,e)=>Close();
        confirm.Click+=(s,e)=>{
            try{enableStartup();}
            catch(Exception){
                status.Text="未能开启，请检查启动文件夹的写入权限或同名快捷方式。可稍后在设置中重试。";
                status.Foreground=Ink("#FFC7C3");return;
            }
            Close();
        };
        buttons.Children.Add(cancel);buttons.Children.Add(confirm);block.Children.Add(buttons);
        Loaded+=(s,e)=>cancel.Focus();
    }
    static void LaunchAfterInstall(bool ask){
        if(ask){
            new Setup(Install.Installed,()=>LoginStartup.Current(Install.Exe).Set(true)).ShowDialog();
            // Failure to remember the prompt must not prevent application launch.
            try{Install.MarkStartupPrompted();}
            catch(IOException){}catch(UnauthorizedAccessException){}catch(System.Security.SecurityException){}
        }
        Process.Start(new ProcessStartInfo(Install.Exe,"--after-install"){UseShellExecute=false,WorkingDirectory=Install.Base});
    }
    void ChooseDirectory(){
        if(working)return;
        try{
            string dir=FolderPicker.Select(new WindowInteropHelper(this).Handle,destination.Text);
            if(String.IsNullOrEmpty(dir))return;
            if(!String.Equals(WPath.GetFileName(dir),"PPIsland",StringComparison.OrdinalIgnoreCase)&&
               !String.Equals(dir,Install.Base,StringComparison.OrdinalIgnoreCase))dir=WPath.Combine(dir,"PPIsland");
            destination.Text=dir;destination.CaretIndex=dir.Length;
        }catch{status.Text="无法打开文件夹选择器，请直接输入完整安装路径。";}
    }
    void Run(){
        if(working)return;
        working=true;cancel.IsEnabled=confirm.IsEnabled=false;
        status.Text=remove?"正在卸载…":"正在校验并安装…";
        string path=destination.Text;
        bool link=desktop.IsChecked==true;
        destination.IsEnabled=desktop.IsEnabled=false;
        var worker=new Thread(delegate(){
            string error=null;bool ask=false;
            try{
                if(remove)Install.Uninstall();
                else ask=Install.Run(link,path);
            }catch(Exception ex){error=ex.Message;}
            Dispatcher.BeginInvoke(new Action(()=>{
                working=false;
                if(error==null){
                    if(!remove){
                        Hide();
                        try{LaunchAfterInstall(ask);}
                        catch(Exception ex){MessageBox.Show("已安装，请从开始菜单打开 PP 灵动岛。\n"+ex.Message,"PP 灵动岛",MessageBoxButton.OK,MessageBoxImage.Warning);}
                    }
                    Close();return;
                }
                status.Text=error;status.Foreground=Ink("#FFC7C3");
                destination.IsEnabled=desktop.IsEnabled=cancel.IsEnabled=confirm.IsEnabled=true;
            }));
        });
        // Shell link creation needs STA. Keep the installer responsive during retries.
        worker.SetApartmentState(ApartmentState.STA);
        worker.Start();
    }
#if !REMOVE_ONLY
    static int ApplyUpdate(string[] args){
        int pid;Guid nonce;
        if(args.Length!=3||!Int32.TryParse(args[1],out pid)||pid<=0||
           !Guid.TryParseExact(args[2],"N",out nonce)||!Install.Installed)return 2;
        bool acknowledged=false;
        try{
            using(var current=Process.GetProcessById(pid))
            using(var ready=EventWaitHandle.OpenExisting(@"Local\PPIsland.Update."+nonce.ToString("N"))){
                if(!String.Equals(current.MainModule.FileName,Install.Exe,StringComparison.OrdinalIgnoreCase)||
                   AssemblyName.GetAssemblyName(Install.Exe).Version>=Assembly.GetExecutingAssembly().GetName().Version)return 2;
                Install.Extract(null);
                ready.Set();acknowledged=true;
                if(!current.WaitForExit(30000))throw new IOException("旧版仍在使用，请从托盘退出后重试。");
            }
            bool ask=Install.Run(false,Install.Base,true);
            LaunchAfterInstall(ask);
            return 0;
        }catch(Exception ex){
            if(acknowledged)MessageBox.Show("未能完成更新。"+ex.Message+"\n请从原位置重新打开灵动岛，或运行完整安装包。","PP 灵动岛",MessageBoxButton.OK,MessageBoxImage.Warning);
            return 1;
        }
    }
#endif
    [STAThread] public static int Main(string[] args){
        bool verify=Array.IndexOf(args,"--verify")>=0;
        bool preview=Array.IndexOf(args,"--preview")>=0;
        bool uninstall=Array.IndexOf(args,"--uninstall")>=0||
            String.Equals(WPath.GetFileName(Install.Setup),"Uninstall.exe",StringComparison.OrdinalIgnoreCase);
        try{
#if REMOVE_ONLY
            uninstall=true;
            if(verify)return 0;
#else
            if(verify){Install.Extract(null);return 0;}
#endif
            if(uninstall&&!preview&&String.Equals(WPath.GetFileName(Install.Setup),"Uninstall.exe",StringComparison.OrdinalIgnoreCase)){
                // The running application image cannot be deleted across volumes.
                // Start the confirmation dialog from the user's temporary folder.
                var temp=WPath.Combine(WPath.GetTempPath(),"PPIsland-Remove-"+Guid.NewGuid().ToString("N")+".exe");
                File.Copy(Install.Setup,temp);
                Process.Start(new ProcessStartInfo(temp,"--uninstall"){UseShellExecute=false});
                return 0;
            }
            bool first;
            using(var mutex=new Mutex(true,@"Local\PPIsland.Setup",out first)){
                if(!first)return 0;
#if !REMOVE_ONLY
                if(args.Length>0&&args[0]=="--apply-update")return ApplyUpdate(args);
#endif
                var app=new Application();
                return app.Run(new Setup(uninstall,preview));
            }
        }catch(Exception e){
            if(!verify&&!preview)MessageBox.Show(e.Message,"PP 灵动岛",MessageBoxButton.OK,MessageBoxImage.Error);
            return 1;
        }
    }
}
