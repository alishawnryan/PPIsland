$ErrorActionPreference='Stop'
$names=@('README.md','deploy.py','deploy.sh','relay.cjs','mobile.html','test.cjs','Dockerfile','compose.yaml','Caddyfile','.dockerignore','.env.example')
$target=Join-Path (Split-Path -Parent $PSScriptRoot) 'PP灵动岛-互传服务-0.4.3-自动部署.zip'
$zip=[IO.Compression.ZipArchive]::new([IO.File]::Create($target),[IO.Compression.ZipArchiveMode]::Create)
try{
    foreach($name in $names){
        [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $PSScriptRoot $name),$name)
    }
}finally{$zip.Dispose()}
$zip=[IO.Compression.ZipFile]::OpenRead($target)
try{
    if($zip.Entries.Count -ne $names.Count){throw 'Incomplete archive'}
    foreach($name in $names){
        $reader=$zip.GetEntry($name).Open()
        try{
            if((Get-FileHash -InputStream $reader).Hash -ne (Get-FileHash -LiteralPath (Join-Path $PSScriptRoot $name)).Hash){throw "Invalid $name"}
        }finally{$reader.Dispose()}
    }
}finally{$zip.Dispose()}
Write-Output "Verified $target"
