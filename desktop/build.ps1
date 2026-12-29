param([switch]$AppOnly,[switch]$DragPreview,[switch]$TestPlugins)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
Push-Location $PSScriptRoot
try {
    $ver='1.0.4402.50'
    $fw=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
    $compiler=Join-Path $fw 'csc.exe'
    $out=(New-Item -ItemType Directory -Path '.\out' -Force).FullName
    $work=(New-Item -ItemType Directory -Path '.\obj' -Force).FullName
    $sdk=Join-Path $PSScriptRoot "vendor\WebView2-$ver"
    $package=Join-Path $PSScriptRoot "vendor\Microsoft.Web.WebView2.$ver.nupkg"
    if(!(Test-Path -LiteralPath $package)){
        [void](New-Item -ItemType Directory -Path '.\vendor' -Force)
        Invoke-WebRequest -Uri "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$ver/microsoft.web.webview2.$ver.nupkg" -OutFile $package
    }
    if((Get-FileHash -LiteralPath $package).Hash -ne 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B'){throw 'Invalid WebView2 package'}
    if(!(Test-Path -LiteralPath $sdk)){Expand-Archive -LiteralPath $package -DestinationPath $sdk}
    foreach($file in @('lib\net462\Microsoft.Web.WebView2.Wpf.dll','lib\net462\Microsoft.Web.WebView2.Core.dll','runtimes\win-x64\native\WebView2Loader.dll','NOTICE.txt','LICENSE.txt')){
        Copy-Item -LiteralPath (Join-Path $sdk $file) -Destination $out -Force
    }
    [IO.File]::AppendAllText((Join-Path $out 'NOTICE.txt'),"`r`n"+[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'vendor\qr\MIT.txt')))
    . .\mail-packages.ps1
    $common=@('/nologo','/utf8output','/optimize+','/codepage:65001','/platform:x64')
    & $compiler @common /target:exe "/out:$work\Icon.exe" /r:System.Drawing.dll Icon.cs
    if($LASTEXITCODE -ne 0){throw 'Icon compilation failed'}
    & "$work\Icon.exe" "$work\moon.ico"
    if($LASTEXITCODE -ne 0){throw 'Icon generation failed'}
    $number=[regex]::Match([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'ReleaseVersion.cs')),'Number="(\d+\.\d+\.\d+)"').Groups[1].Value
    if(!$number){throw 'Invalid desktop version'}
    $manifest=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'app.manifest')) -replace '<assemblyIdentity version="[^"]+"', ('<assemblyIdentity version="'+$number+'.0"')
    [IO.File]::WriteAllText("$work\app.manifest",$manifest)
    $gui=@('/target:winexe',"/win32icon:$work\moon.ico","/win32manifest:$work\app.manifest",'/r:System.Drawing.dll','/r:System.Windows.Forms.dll')
    if(!(Test-Path -LiteralPath '..\music\UIAutomationClient.dll')){ & ..\music\build.ps1 }
    Copy-Item -LiteralPath '..\music\UIAutomationClient.dll' -Destination $out -Force
    & $compiler @common /target:exe "/out:$out\PlayerTransport.exe" /r:System.Web.Extensions.dll "/r:$out\UIAutomationClient.dll" /r:Accessibility.dll ..\music\PlayerReader.cs ..\music\PlaybackBar.cs ..\music\PlayerActivity.cs
    if($LASTEXITCODE -ne 0){throw 'PlayerTransport build failed'}
    & node .\ui.cjs
    if($LASTEXITCODE -ne 0){throw 'UI build failed'}
    $refs=@("/r:$fw\WPF\WindowsBase.dll","/r:$fw\WPF\PresentationCore.dll","/r:$fw\WPF\PresentationFramework.dll",
        "/r:$out\Microsoft.Web.WebView2.Core.dll","/r:$out\Microsoft.Web.WebView2.Wpf.dll",'/r:System.Xaml.dll',
        '/r:System.Web.Extensions.dll','/r:System.Net.Http.dll')
    $winmd=(Get-ChildItem -Path "${env:ProgramFiles(x86)}\Windows Kits\10\UnionMetadata" -Filter Windows.winmd -Recurse | Where-Object { $_.Directory.Name -like '10.*' } | Sort-Object FullName -Descending | Select-Object -First 1).FullName
    $facade=(Get-ChildItem -Path "$env:WINDIR\Microsoft.NET\assembly\GAC_MSIL\System.Runtime" -Filter System.Runtime.dll -Recurse | Select-Object -First 1).FullName
    $refs+=@("/r:$winmd","/r:$fw\System.Runtime.WindowsRuntime.dll","/r:$facade")
    $sources=@('/define:PP_CORE','ReleaseVersion.cs','ReleaseUpdater.cs','/resource:update-public.xml,update-public.xml',
        '/resource:..\plugins\catalog.json,catalog.json','/resource:plugins.html,plugins.html','PluginFriend.cs','PluginWindow.cs',
        'PluginStore.cs','IslandPlugins.cs','Island.cs','CompositionView.cs','Displays.cs','ScreenOptions.cs','DropTarget.cs',
        'LocalPictures.cs','SnipWindow.cs','SnipEditor.cs','PinnedShot.cs','IslandCapture.cs','IslandTools.cs','ShareSession.cs','Launcher.cs','TrayRenderer.cs')
    $sources+='LoginStartup.cs'
    if($DragPreview){
        $preview=Join-Path $work 'drag-preview'
        [void](New-Item -ItemType Directory -Path $preview -Force)
        Copy-Item -Path "$out\*" -Exclude 'PPIsland.exe' -Destination $preview -Recurse -Force
        $out=$preview
        $sources+=@('/define:DROP_FIXTURE','test\DropFixture.cs')
    }
    & $compiler @common @gui @refs "/out:$out\PPIsland.exe" /r:System.Security.dll /r:System.IO.Compression.dll /r:Microsoft.CSharp.dll @sources
    if($LASTEXITCODE -ne 0){throw 'Desktop compilation failed'}
    . .\plugin-packages.ps1
    Write-Output "Built $out\PPIsland.exe"
    if($TestPlugins){
        $case=New-Item -ItemType Directory -Path "$work\plugin-test-$([guid]::NewGuid().ToString('N'))"
        foreach($name in @('PPIsland.exe.config','Microsoft.Web.WebView2.Wpf.dll','Microsoft.Web.WebView2.Core.dll','WebView2Loader.dll')){
            Copy-Item -LiteralPath "$out\$name" -Destination $case
        }
        & $compiler @common @refs /target:exe /main:PluginCheck "/out:$case\PPIsland.exe" /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Security.dll /r:System.IO.Compression.dll /r:Microsoft.CSharp.dll @sources test\PluginCheck.cs
        if($LASTEXITCODE){throw 'Plugin test compilation failed'}
        & "$case\PPIsland.exe" "$PSScriptRoot\..\artifacts\v$number" "$out\shell" "$case"
        if($LASTEXITCODE){throw 'Plugin verification failed'}
        return
    }
    if(!$AppOnly -and !$DragPreview){ & .\package.ps1 }
} finally { Pop-Location }
