# Called by build.ps1. Pin the exact binary graph used by the .NET 4.8 client.
$mailPackages=Get-Content -LiteralPath "$PSScriptRoot/mail-packages.json" -Raw | ConvertFrom-Json
$nuget=New-Item -ItemType Directory -Force -Path "$PSScriptRoot/vendor/mail"
$mailRefs=@()
$mailFiles=@('PPIsland.exe.config')
$redirects=@()
$notice="`r`nMailKit, MimeKit.Core - Copyright (c) 2013-2026 Jeffrey Stedfast, .NET Foundation and contributors`r`nMicrosoft .NET libraries and MSAL - Copyright (c) Microsoft Corporation and contributors.`r`n"
foreach($dep in $mailPackages){
    $id=$dep.package.ToLowerInvariant()
    $v=$dep.version
    $name="$id.$v.nupkg"
    $archive=Join-Path $nuget $name
    if(!(Test-Path -LiteralPath $archive)){
        Invoke-WebRequest -Uri "https://api.nuget.org/v3-flatcontainer/$id/$v/$name" -OutFile $archive
    }
    if((Get-FileHash -LiteralPath $archive).Hash -ne $dep.hash){throw "Library hash mismatch for $name"}
    $dll=Join-Path $out $dep.dll
    $zip=[IO.Compression.ZipFile]::OpenRead($archive)
    try{
        if($id -eq 'otp.net'){
            $reader=[IO.StreamReader]::new($zip.GetEntry('LICENSE.txt').Open())
            try{$notice+=[Environment]::NewLine+$reader.ReadToEnd()}finally{$reader.Dispose()}
        }
        $entry=$zip.GetEntry("lib/$($dep.lib)/$($dep.dll)")
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$dll,$true)
    }finally{$zip.Dispose()}
    $asm=[Reflection.AssemblyName]::GetAssemblyName($dll)
    $token=[BitConverter]::ToString($asm.GetPublicKeyToken()).Replace('-','').ToLowerInvariant()
    $redirects+='<dependentAssembly><assemblyIdentity name="'+$asm.Name+'" publicKeyToken="'+$token+'" culture="neutral"/><bindingRedirect oldVersion="0.0.0.0-'+$asm.Version+'" newVersion="'+$asm.Version+'"/></dependentAssembly>'
    $mailFiles+=$dep.dll
    if($id -in @('otp.net','mailkit','mimekit.core','microsoft.identity.client','microsoft.identitymodel.abstractions','microsoft.bcl.asyncinterfaces','system.memory','system.threading.tasks.extensions')){$mailRefs+="/r:$dll"}
    $notice+=[Environment]::NewLine+$dep.package+' '+$v+' (MIT)'
}
$config='<configuration><runtime><assemblyBinding xmlns="urn:schemas-microsoft-com:asm.v1">'+($redirects -join '')+'</assemblyBinding></runtime></configuration>'
[IO.File]::WriteAllText((Join-Path $out 'PPIsland.exe.config'),$config)
[IO.File]::AppendAllText((Join-Path $out 'NOTICE.txt'),$notice+[Environment]::NewLine+[IO.File]::ReadAllText((Join-Path $nuget 'MIT.txt')))
$source='internal static class MailFiles { public static readonly string[] Names={"'+($mailFiles -join '","')+'"};}'
[IO.File]::WriteAllText((Join-Path $work 'MailFiles.cs'),$source)
