using System;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

static class DropFixture {
    public static UIElement Wrap(UIElement view){
        var grid=new Grid();grid.Children.Add(view);
        var button=new TextBlock{Text="拖入两份测试文件",Foreground=Brushes.White,Background=Brushes.SlateBlue,
            HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Bottom,
            Padding=new Thickness(28,18,28,18),FontSize=16,Margin=new Thickness(0,0,0,20)};
        button.MouseLeftButtonDown+=(s,e)=>{
            var dir=AppDomain.CurrentDomain.BaseDirectory;
            var data=new DataObject();
            data.SetData(DataFormats.FileDrop,new[]{Path.Combine(dir,"LICENSE.txt"),Path.Combine(dir,"NOTICE.txt")});
            var result=DragDrop.DoDragDrop(button,data,DragDropEffects.Copy|DragDropEffects.Move|DragDropEffects.Link);
            button.Text="Windows 拖放结果 "+result;
            e.Handled=true;
        };
        grid.Children.Add(button);
        return grid;
    }
}
