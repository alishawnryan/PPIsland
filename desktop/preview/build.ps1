param([switch]$SkipAppBuild,[switch]$Check)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Push-Location (Join-Path $PSScriptRoot '..')
try {
    if(!$SkipAppBuild){ & .\build.ps1 -AppOnly }
    & node ..\prototype\study\build.cjs --duo
    if($LASTEXITCODE){throw 'Preview generation failed'}
    $dir=(New-Item -ItemType Directory -Force -Path '.\obj\duo').FullName
    $stage=(New-Item -ItemType Directory -Force -Path "$dir\viewer").FullName
    $null=New-Item -ItemType Directory -Force -Path "$stage\ui"
    $name='PP灵动岛-冰镜与追光'
    $root=(Resolve-Path -LiteralPath '..').Path
    $html=Join-Path $root "$name-交互样稿.html"
    $exe=Join-Path $root "$name-独立体验.exe"
    Copy-Item -LiteralPath $html -Destination "$stage\ui\index.html" -Force
    $files=@('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.Wpf.dll','WebView2Loader.dll','PlayerTransport.exe','UIAutomationClient.dll','NOTICE.txt','LICENSE.txt')
    foreach($file in $files){Copy-Item -LiteralPath ".\out\$file" -Destination $stage -Force}
    $fw=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
    $kits=Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Windows Kits\10\UnionMetadata'
    $winmd=(Get-ChildItem -Path $kits -Filter Windows.winmd -Recurse | Where-Object { $_.Directory.Name -like '10.*' } | Sort-Object FullName -Descending | Select-Object -First 1).FullName
    $facade=(Get-ChildItem -Path "$env:WINDIR\Microsoft.NET\assembly\GAC_MSIL\System.Runtime" -Filter System.Runtime.dll -Recurse | Select-Object -First 1).FullName
    $refs=@("/r:$fw\WPF\WindowsBase.dll","/r:$fw\WPF\PresentationCore.dll","/r:$fw\WPF\PresentationFramework.dll",
        "/r:$stage\Microsoft.Web.WebView2.Core.dll","/r:$stage\Microsoft.Web.WebView2.Wpf.dll",'/r:System.Xaml.dll',
        '/r:System.Web.Extensions.dll','/r:System.Net.Http.dll',"/r:$winmd","/r:$fw\System.Runtime.WindowsRuntime.dll","/r:$facade")
    $flags=@('/nologo','/optimize+','/platform:x64','/codepage:65001','/target:winexe','/win32icon:obj\moon.ico','/win32manifest:obj\app.manifest')
    & "$fw\csc.exe" @flags @refs "/out:$stage\ThemeShow.exe" .\BackgroundPlayer.cs .\PlayerSession.cs .\preview\ThemeShow.cs
    if($LASTEXITCODE){throw 'Viewer build failed'}
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip="$dir\viewer.zip"
    $stream=[IO.File]::Create($zip)
    try {
        $bundle=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
        try{
            foreach($file in $files+@('ThemeShow.exe','ui/index.html')){
                $null=[IO.Compression.ZipFileExtensions]::CreateEntryFromFile($bundle,(Join-Path $stage $file),$file)
            }
        }finally{$bundle.Dispose()}
    }finally{$stream.Dispose()}
    & "$fw\csc.exe" @flags "/out:$exe" "/resource:$zip,viewer.zip" /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Windows.Forms.dll .\preview\Pack.cs
    if($LASTEXITCODE){throw 'Preview packaging failed'}
    Write-Output "$exe"
    if($Check){
        $proc=Start-Process -FilePath $exe -WindowStyle Hidden -ArgumentList '--check' -PassThru -Wait
        if($proc.ExitCode){throw "Preview read-only smoke exit $($proc.ExitCode)"}
        Write-Output 'WebView2 preview and read-only CloudMusic heart ready'
    }
} finally {Pop-Location}
