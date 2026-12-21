#requires -Version 7.2
# One-time initialization on the publisher PC. Existing trust roots are never overwritten.
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$pub=Join-Path $root 'desktop/update-public.xml'
$dir=Join-Path $env:LOCALAPPDATA 'PPIsland-Publisher'
$private=Join-Path $dir 'update-signing.key.dpapi'
if((Test-Path -LiteralPath $pub) -or (Test-Path -LiteralPath $private)){throw 'A release key already exists. Keep the established trust root.'}
[void](New-Item -ItemType Directory -Path $dir -Force)
$rsa=[Security.Cryptography.RSA]::Create(3072)
try{
    $data=$rsa.ExportPkcs8PrivateKey()
    try{
        $cipher=[Security.Cryptography.ProtectedData]::Protect($data,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
        $stream=[IO.File]::Open($private,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
        try{$stream.Write($cipher,0,$cipher.Length)}finally{$stream.Dispose()}
    }finally{[Array]::Clear($data,0,$data.Length)}
    [IO.File]::WriteAllText($pub,$rsa.ToXmlString($false))
}finally{$rsa.Dispose()}
Write-Output 'Created a public verification key and a DPAPI-protected publisher key outside the project.'
