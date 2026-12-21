$ErrorActionPreference = 'Stop'
$framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
Push-Location $PSScriptRoot
try {
    # The imported Windows type library is immutable while a player is running.
    if (-not (Test-Path -LiteralPath '.\UIAutomationClient.dll' -PathType Leaf)) {
        & (Join-Path $framework 'csc.exe') /nologo /codepage:65001 ImportAccessibility.cs
        if ($LASTEXITCODE -ne 0) { throw 'Type library import failed' }
        & .\ImportAccessibility.exe
        if ($LASTEXITCODE -ne 0) { throw 'UIAutomation type library unavailable' }
    }
    [void][Reflection.AssemblyName]::GetAssemblyName((Resolve-Path -LiteralPath '.\UIAutomationClient.dll').Path)
    & (Join-Path $framework 'csc.exe') /nologo /optimize+ /codepage:65001 /target:exe /out:PlayerTransport.exe /r:System.Web.Extensions.dll /r:UIAutomationClient.dll /r:Accessibility.dll PlayerReader.cs PlaybackBar.cs PlayerActivity.cs
    if ($LASTEXITCODE -ne 0) { throw 'PlayerTransport build failed' }
    & (Join-Path $framework 'csc.exe') /nologo /optimize+ /codepage:65001 /target:winexe '/out:..\PP灵动岛-音乐联调.exe' /r:System.Windows.Forms.dll Launch.cs
    if ($LASTEXITCODE -ne 0) { throw 'Launcher build failed' }
} finally { Pop-Location }
