param([switch]$Live)
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try{
    $fw="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319";
    $winmd=(Get-ChildItem -Path "${env:ProgramFiles(x86)}\Windows Kits\10\UnionMetadata" -Filter Windows.winmd -Recurse | Where-Object { $_.Directory.Name -like '10.*' } | Sort-Object FullName -Descending | Select-Object -First 1).FullName
    $facade=(Get-ChildItem -Path "$env:WINDIR\Microsoft.NET\assembly\GAC_MSIL\System.Runtime" -Filter System.Runtime.dll -Recurse | Select-Object -First 1).FullName
    $dir=New-Item -Type Directory -Path ".\obj\snip-review-$([guid]::NewGuid().ToString('N'))"
    $refs=@('/r:System.Web.Extensions.dll','/r:System.Net.Http.dll','/r:System.Security.dll','/r:System.Drawing.dll','/r:System.Windows.Forms.dll',"/r:$winmd","/r:$fw\System.Runtime.WindowsRuntime.dll","/r:$facade")
    & "$fw\csc.exe" /nologo /platform:x64 /utf8output /codepage:65001 @refs /target:library "/out:$dir\PP.translate.dll" PluginFriend.cs Translator.cs SnipTranslation.cs Ocr.cs
    if($LASTEXITCODE){throw 'compile plugin'}

    & "$fw\csc.exe" /nologo /platform:x64 /utf8output /codepage:65001 /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Net.Http.dll "/out:$dir\PPIsland.exe" test\SnipTranslationCheck.cs
    if($LASTEXITCODE){throw 'compile test'}
    $test=(New-Item -Type Directory -Path "$dir\$([Guid]::NewGuid().ToString('N'))").FullName
    $test
    $mode=if($Live){'-live'}else{'-offline'}
    & "$dir\PPIsland.exe" $test $mode
    if($LASTEXITCODE){throw 'test failed'}
}finally{Pop-Location}
