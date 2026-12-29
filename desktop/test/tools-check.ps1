param([switch]$Live)
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
$dir=$null
try{
    $fw="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
    $winmd=(Get-ChildItem -Path "${env:ProgramFiles(x86)}\Windows Kits\10\UnionMetadata" -Filter Windows.winmd -Recurse | Where-Object { $_.Directory.Name -like '10.*' } | Sort-Object FullName -Descending | Select-Object -First 1).FullName
    $facade=(Get-ChildItem -Path "$env:WINDIR\Microsoft.NET\assembly\GAC_MSIL\System.Runtime" -Filter System.Runtime.dll -Recurse | Select-Object -First 1).FullName
    $dir=New-Item -Type Directory -Path ".\obj\tools-$([Guid]::NewGuid().ToString('N'))"
    Copy-Item -Path .\out\Microsoft.Web.WebView2.*.dll,.\out\WebView2Loader.dll -Destination $dir
    $refs=@("/r:$fw\WPF\WindowsBase.dll","/r:$fw\WPF\PresentationCore.dll","/r:$fw\WPF\PresentationFramework.dll",
        "/r:$dir\Microsoft.Web.WebView2.Core.dll","/r:$dir\Microsoft.Web.WebView2.Wpf.dll",'/r:System.Xaml.dll',
        '/r:System.Web.Extensions.dll','/r:System.Net.Http.dll','/r:System.Security.dll','/r:System.Drawing.dll','/r:System.Windows.Forms.dll',
        "/r:$winmd","/r:$fw\System.Runtime.WindowsRuntime.dll","/r:$facade")
    & "$fw\csc.exe" /nologo /platform:x64 /utf8output /codepage:65001 @refs "/out:$dir\Check.exe" /resource:memory.html,memory.html test\ToolsCheck.cs MemoryShelf.cs MemoryWindow.cs Translator.cs Ocr.cs LocalPictures.cs ShareSession.cs RelayClient.cs FileTransfers.cs
    if($LASTEXITCODE){throw 'Tools compile failed'}
    $mode=if($Live){'-live'}else{'-offline'}
    & "$dir\Check.exe" "$dir" $mode
    if($LASTEXITCODE){throw 'Tools verification failed'}
}finally{
    if($dir){
        $base=(Resolve-Path -LiteralPath '.\obj').Path
        $full=(Resolve-Path -LiteralPath $dir.FullName).Path
        if((Split-Path -Parent $full) -eq $base -and (Split-Path -Leaf $full) -match '^tools-[a-f0-9]{32}$'){
            # WebView2 briefly holds files open as the isolated profile shuts down.
            for($i=0;$i -lt 8 -and (Test-Path -LiteralPath $full);$i++){
                Start-Sleep -Milliseconds 350
                Remove-Item -LiteralPath $full -Recurse -Force -ErrorAction SilentlyContinue
            }
        }
    }
    Pop-Location
}
