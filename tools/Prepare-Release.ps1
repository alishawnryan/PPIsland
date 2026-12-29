#requires -Version 7.2
param([switch]$UseExistingBuild)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$root=Split-Path -Parent $PSScriptRoot
Push-Location $root
try{
    $version=[regex]::Match([IO.File]::ReadAllText((Resolve-Path 'desktop/ReleaseVersion.cs')),'Number="(\d+\.\d+\.\d+)"').Groups[1].Value
    if(!$version){throw 'ReleaseVersion.Number must be x.y.z'}
    $notes=(Get-Content -Raw -LiteralPath "docs/releases/v$version.md").Trim()
    if($notes.Length -lt 1 -or $notes.Length -gt 4000){throw 'Release notes must have 1 to 4000 characters'}
    if(!$UseExistingBuild){ & .\desktop\build.ps1 }
    $source=(Get-Item -LiteralPath "PP灵动岛-暮色体验版-$version-安装.exe").FullName
    if([Reflection.AssemblyName]::GetAssemblyName($source).Version.ToString() -ne "$version.0"){throw 'Installer version mismatch'}
    $verify=Start-Process -FilePath $source -ArgumentList '--verify' -Wait -PassThru -WindowStyle Hidden
    if($verify.ExitCode -ne 0){throw 'Installer verification failed'}
    $out=(New-Item -ItemType Directory -Path "artifacts/v$version" -Force).FullName
    $exe=Join-Path $out 'PPIsland-Setup-x64.exe'
    $manifest=Join-Path $out 'PPIsland-update.json'
    Copy-Item -LiteralPath $source -Destination $exe -Force
    $info=Get-Item -LiteralPath $exe
    $hash=(Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash
    $json=[ordered]@{
        product='PPIsland-x64'
        repository='alishawnryan/PPIsland'
        version=$version
        length=$info.Length
        sha256=$hash
        notes=$notes
    } | ConvertTo-Json -Compress
    $payload=[Text.Encoding]::UTF8.GetBytes($json)
    $path=Join-Path $env:LOCALAPPDATA 'PPIsland-Publisher/update-signing.key.dpapi'
    if(!(Test-Path -LiteralPath $path)){throw 'Use the original publisher account. The private signing key is not in the repository.'}
    $key=[Security.Cryptography.RSA]::Create()
    try{
        $data=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($path),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
        try{
            $bytes=0
            $key.ImportPkcs8PrivateKey($data,[ref]$bytes)
            if($key.ToXmlString($false) -cne (Get-Content -Raw -LiteralPath 'desktop/update-public.xml').Trim()){throw 'Publisher key does not match client trust root'}
        }finally{[Array]::Clear($data,0,$data.Length)}
        $signature=$key.SignData($payload,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
        $envelope=[ordered]@{payload=[Convert]::ToBase64String($payload);signature=[Convert]::ToBase64String($signature)} | ConvertTo-Json -Compress
        [IO.File]::WriteAllText($manifest,$envelope)
        . .\tools\Prepare-Plugins.ps1
    }finally{$key.Dispose()}
    # The three offline previews are generated solely from versioned sources.
    & node prototype/study/navigation.cjs
    if($LASTEXITCODE){throw 'Navigation preview build failed'}
    & node prototype/study/build.cjs --duo
    if($LASTEXITCODE){throw 'Full theme preview build failed'}
    & node prototype/study/build.cjs --trio
    if($LASTEXITCODE){throw 'Trio preview build failed'}
    Copy-Item -LiteralPath 'PP灵动岛-浮岛书签墨滴-交互样稿.html' -Destination (Join-Path $out 'PPIsland-Trio.html') -Force
    Copy-Item -LiteralPath 'PP灵动岛-导航动效预览.html' -Destination (Join-Path $out 'PPIsland-Navigation.html') -Force
    Copy-Item -LiteralPath 'PP灵动岛-冰镜与追光-交互样稿.html' -Destination (Join-Path $out 'PPIsland-Themes.html') -Force
    # Assets sort by filename. Keep the signed updater URL and provide an identical first entry.
    Copy-Item -LiteralPath $exe -Destination (Join-Path $out '00-PPIsland-Setup-x64.exe') -Force
    $sums=foreach($name in @('00-PPIsland-Setup-x64.exe','PPIsland-Setup-x64.exe','PPIsland-Navigation.html','PPIsland-Themes.html','PPIsland-Trio.html','PPIsland-update.json')+$pluginAssets){
        (Get-FileHash -LiteralPath (Join-Path $out $name) -Algorithm SHA256).Hash.ToLowerInvariant()+'  '+$name
    }
    [IO.File]::WriteAllLines((Join-Path $out 'SHA256SUMS.txt'),[string[]]$sums)
    & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /platform:x64 /codepage:65001 /r:System.Net.Http.dll /r:System.Web.Extensions.dll /resource:desktop\update-public.xml,update-public.xml /out:desktop\obj\UpdateCheck.exe desktop\test\UpdateCheck.cs desktop\ReleaseUpdater.cs desktop\ReleaseVersion.cs
    if($LASTEXITCODE){throw 'Update validator did not compile'}
    & .\desktop\obj\UpdateCheck.exe
    if($LASTEXITCODE){throw 'Update client tests failed'}
    $testCopy=Join-Path $root ('desktop/obj/verify-download-'+[Guid]::NewGuid().ToString('N')+'.exe')
    try{
        & .\desktop\obj\UpdateCheck.exe $manifest $exe $testCopy
        if($LASTEXITCODE){throw 'Signed release verification failed'}
        $marker=Get-Content -LiteralPath $testCopy -Stream 'Zone.Identifier'
        if($marker -notcontains 'ZoneId=3' -or $marker -notcontains "HostUrl=https://github.com/alishawnryan/PPIsland/releases/download/v$version/PPIsland-Setup-x64.exe"){
            throw 'Downloaded installer is missing Windows origin metadata'
        }
        Write-Output 'Verified Windows Internet zone and download URL.'
    }finally{
        if(Test-Path -LiteralPath $testCopy){Remove-Item -LiteralPath $testCopy}
    }
    Write-Output "Ready v$version · $out"
}finally{Pop-Location}
