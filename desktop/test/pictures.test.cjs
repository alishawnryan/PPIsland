const {execFileSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),test=require('node:test');
test('隔离窗口站验证截图标注、撤销、置顶、剪贴板、快捷键与文件拖放',()=>{
  const cwd=path.join(__dirname,'..'),fw=path.join(process.env.WINDIR,'Microsoft.NET/Framework64/v4.0.30319');
  fs.mkdirSync(path.join(cwd,'obj'),{recursive:true});
  const dir=fs.mkdtempSync(path.join(cwd,'obj','pictures-')),exe=path.join(dir,'Pictures.exe');
  const options={cwd,windowsHide:true,stdio:'inherit',timeout:20000};
  try{
    execFileSync(path.join(fw,'csc.exe'),[
      '/nologo','/platform:x64','/utf8output','/codepage:65001','/r:System.Net.Http.dll','/r:System.Web.Extensions.dll',
      '/r:System.Security.dll','/r:System.Drawing.dll','/r:System.Windows.Forms.dll','/r:System.Xaml.dll',
      ...['PresentationCore','WindowsBase','PresentationFramework'].map(n=>'/r:'+path.join(fw,'WPF',n+'.dll')),
      '/out:'+exe,path.join('test','PictureCheck.cs'),'SnipWindow.cs','SnipEditor.cs','PinnedShot.cs','LocalPictures.cs','ShareSession.cs','RelayClient.cs','Launcher.cs',
      'FileTransfers.cs','DropTarget.cs'
    ],options);
    execFileSync(exe,[dir],options);
    fs.copyFileSync(path.join(dir,'editor.png'),path.join(cwd,'obj','editor50.png'));
  }finally{
    if(path.dirname(dir)===path.join(cwd,'obj')&&path.basename(dir).startsWith('pictures-'))fs.rmSync(dir,{recursive:true,force:true});
  }
});
