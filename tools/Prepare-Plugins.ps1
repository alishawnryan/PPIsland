# Run inside Prepare-Release with its already authenticated publisher key.
$directory=Join-Path $root 'desktop/obj/plugins'
$catalog=Get-Content -Raw -LiteralPath 'plugins/catalog.json' | ConvertFrom-Json -AsHashtable
$catalog.product='PPIsland-plugins'
$catalog.version=$version
$pluginAssets=@('PPIsland-plugins.json')
foreach($card in $catalog.plugins){
    $id=$card.id
    if($id -cnotmatch '^[a-z][a-z0-9-]{1,31}$'){throw 'Invalid plugin id'}
    $custom=Join-Path $root "plugins/$id"
    $folder=Join-Path $directory $id
    if(Test-Path -LiteralPath (Join-Path $custom 'extension.js')){
        $folder=$custom
    }
    $meta=Get-Content -Raw -LiteralPath (Join-Path $folder 'plugin.json') | ConvertFrom-Json
    if($meta.id -cne $id){throw "Plugin mismatch: $id"}
    $zipName="PPIsland-plugin-$id.zip"
    $path=Join-Path $out $zipName
    $stream=[IO.File]::Create($path)
    try{
        $zip=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
        try{
            foreach($file in (Get-ChildItem -LiteralPath $folder -File|Sort-Object Name)){
                if($file.Name -cnotmatch '^[A-Za-z0-9][a-zA-Z0-9_.-]{0,100}\.(js|html|css|dll|exe|json|txt)$'){throw "Unexpected file in $id"}
                if($folder -eq $custom -and $file.Name -notin @('extension.js','extension.css','plugin.json')){throw "Unexpected extension payload in $id"}
                [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$file.FullName,$file.Name,[IO.Compression.CompressionLevel]::Optimal)
            }
        }finally{$zip.Dispose()}
    }finally{$stream.Dispose()}
    $card.version=$meta.version
    $card.hash=(Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant()
    $card.size=(Get-Item -LiteralPath $path).Length
    $pluginAssets+=$zipName
}
$raw=[Text.Encoding]::UTF8.GetBytes(($catalog | ConvertTo-Json -Depth 8 -Compress))
$sig=$key.SignData($raw,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
$catalogEnvelope=[ordered]@{payload=[Convert]::ToBase64String($raw);signature=[Convert]::ToBase64String($sig)} | ConvertTo-Json -Compress
[IO.File]::WriteAllText((Join-Path $out 'PPIsland-plugins.json'),$catalogEnvelope)
