$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$files=@('PPIsland.exe','PPIsland.exe.config','Microsoft.Web.WebView2.Core.dll',
    'Microsoft.Web.WebView2.Wpf.dll','WebView2Loader.dll','LICENSE.txt','NOTICE.txt','ui/index.html','ui/island.css','ui/island.js')
 # Feature packages are separate, signed catalogue assets.
# Package the removal helper as a normal, hashed payload member. It has
# no embedded desktop archive and does not copy the running installer.
$setupLibs=@("/r:$fw\WPF\WindowsBase.dll","/r:$fw\WPF\PresentationCore.dll","/r:$fw\WPF\PresentationFramework.dll",
    '/r:System.Xaml.dll','/r:System.IO.Compression.dll')
& $compiler @common @gui @setupLibs /define:REMOVE_ONLY "/out:$out\Uninstall.exe" "$work\MailFiles.cs" ReleaseVersion.cs LoginStartup.cs Install.cs Setup.cs FolderPicker.cs
if($LASTEXITCODE -ne 0){throw 'Removal helper compilation failed'}
$files+='Uninstall.exe'
$payload=Join-Path $work 'desktop.zip'
$digest=Join-Path $work 'digest.txt'
$stream=[IO.File]::Create($payload)
try{
    $zip=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
    try{
        foreach($name in $files){
            $source=Join-Path $out ($name -replace '^ui/','shell/')
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$source,$name,[IO.Compression.CompressionLevel]::Optimal)
        }
    }finally{$zip.Dispose()}
}finally{$stream.Dispose()}
[IO.File]::WriteAllText($digest,(Get-FileHash -LiteralPath $payload).Hash)
$version=[Reflection.AssemblyName]::GetAssemblyName((Join-Path $out 'PPIsland.exe')).Version.ToString(3)
$destination=Join-Path (Split-Path -Parent $PSScriptRoot) "PP灵动岛-暮色体验版-$version-安装.exe"
$setupRefs=$setupLibs+@("/resource:$payload,desktop.zip","/resource:$digest,digest.txt")
& $compiler @common @gui @setupRefs "/out:$destination" "$work\MailFiles.cs" ReleaseVersion.cs LoginStartup.cs Install.cs Setup.cs FolderPicker.cs
if($LASTEXITCODE -ne 0){throw 'Setup compilation failed'}
& $compiler @common @setupRefs /target:exe "/out:$work\PackageCheck.exe" "$work\MailFiles.cs" ReleaseVersion.cs LoginStartup.cs Install.cs test\PackageCheck.cs
if($LASTEXITCODE -ne 0){throw 'Package test compilation failed'}
& "$work\PackageCheck.exe" $destination
if($LASTEXITCODE -ne 0){throw 'Package test failed'}
Write-Output "Packaged $destination"
(Get-FileHash -LiteralPath $destination).Hash
