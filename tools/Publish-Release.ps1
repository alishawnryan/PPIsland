#requires -Version 7.2
# Run from the publisher's checkout after reviewing and committing a release.
# No tokens are read by the script. gh obtains authorization from its own store.
param([switch]$UseExistingBuild,[switch]$CreateRepository)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$repo='alishawnryan/PPIsland'
$root=Split-Path -Parent $PSScriptRoot
$beforePath=$env:PATH
$beforeProxy=$env:HTTPS_PROXY
$beforePrompt=$env:GIT_TERMINAL_PROMPT
Push-Location $root
try{
    if(!(Get-Command gh -ErrorAction SilentlyContinue)){
        $portable=Join-Path $root 'desktop/obj/publish-tools/bin'
        if(!(Test-Path -LiteralPath "$portable/gh.exe")){throw 'Install GitHub CLI from https://cli.github.com/'}
        $env:PATH=$portable+';'+$env:PATH
    }
    if(!$env:HTTPS_PROXY){
        $url=[Uri]'https://github.com'
        $proxy=[Net.WebRequest]::DefaultWebProxy.GetProxy($url)
        if($proxy -and $proxy -ne $url){$env:HTTPS_PROXY=$proxy.AbsoluteUri}
    }
    $env:GIT_TERMINAL_PROMPT='0'
    function Invoke-ReleaseGit {
        & git -c credential.helper= -c 'credential.helper=!gh auth git-credential' @args
        if($LASTEXITCODE){throw "Git failed at $($args[0])"}
    }
    function Invoke-ReleaseHub {
        & gh @args
        if($LASTEXITCODE){throw "GitHub CLI failed at $($args[0])"}
    }
    if((Invoke-ReleaseGit branch --show-current) -ne 'main'){throw 'Switch to the reviewed main branch first'}
    if((Invoke-ReleaseGit remote get-url origin) -cne "https://github.com/$repo.git"){throw 'Unexpected remote'}
    if(Invoke-ReleaseGit status --porcelain){throw 'Review and commit all changes first'}
    $version=[regex]::Match((Get-Content -LiteralPath 'desktop/ReleaseVersion.cs' -Raw),'Number="(\d+\.\d+\.\d+)"').Groups[1].Value
    if(!$version){throw 'Invalid release version'}
    $tag="v$version"
    $commit=Invoke-ReleaseGit rev-parse HEAD
    $notes="docs/releases/$tag.md"
    if(!(Test-Path -LiteralPath $notes)){throw "Add $notes before publishing"}
    & gh auth status --hostname github.com --active *> $null
    if($LASTEXITCODE){Invoke-ReleaseHub auth login -h github.com -p https --web --skip-ssh-key --clipboard=false}
    if((Invoke-ReleaseHub api user --jq .login) -cne 'alishawnryan'){throw 'Select the correct GitHub account first'}
    & .\tools\Prepare-Release.ps1 -UseExistingBuild:$UseExistingBuild
    if(Invoke-ReleaseGit status --porcelain){throw 'Build changed tracked files. Review before publishing.'}
    $page=& "$PSScriptRoot/ReleasePage.ps1" -Tag $tag
    $notes="artifacts/$tag/release-notes.md"
    [IO.File]::WriteAllText((Join-Path $root $notes),$page.Body)
    $assets=@('00-PPIsland-Setup-x64.exe','PPIsland-Setup-x64.exe','PPIsland-update.json','SHA256SUMS.txt','PPIsland-Navigation.html','PPIsland-Themes.html','PPIsland-Trio.html','PPIsland-plugins.json') | ForEach-Object {"artifacts/$tag/$_"}
    $assets+=@(Get-ChildItem -LiteralPath "artifacts/$tag" -Filter 'PPIsland-plugin-*.zip' -File|ForEach-Object {$_.FullName})
    # gh uses path#label on upload. Digest checks below still use the actual paths.
    $upload=foreach($item in $assets){
        $label=$page.Labels[(Split-Path -Leaf $item)]
        if($label){"$item#$label"}else{$item}
    }
    $info=& gh repo view $repo --json nameWithOwner,visibility 2>$null
    if($LASTEXITCODE){
        if(!$CreateRepository){throw 'Repository unavailable. Use -CreateRepository only for initial publication.'}
        Invoke-ReleaseHub repo create $repo --public --description 'PP灵动岛（PPIsland）· Windows 11 桌面灵动岛（Dynamic Island for Windows），支持插件广场、音乐歌词、截图翻译、快捷启动和文件互传。'
        $info=Invoke-ReleaseHub repo view $repo --json nameWithOwner,visibility
    }
    $meta=$info|ConvertFrom-Json
    if($meta.nameWithOwner -cne $repo -or $meta.visibility -ne 'PUBLIC'){throw 'Unexpected repository or visibility'}
    $remoteHeads=Invoke-ReleaseGit ls-remote --heads origin
    if($remoteHeads){
        if(!($remoteHeads -match 'refs/heads/main$')){throw 'Unexpected remote history'}
        Invoke-ReleaseGit fetch --no-tags origin main
        Invoke-ReleaseGit merge-base --is-ancestor FETCH_HEAD $commit
    }
    $remoteTag=Invoke-ReleaseGit ls-remote origin "refs/tags/$tag"
    if($remoteTag -and ($remoteTag -split '\s+')[0] -ne $commit){throw 'This version already exists at another commit. Increment ReleaseVersion.'}
    $releases=Invoke-ReleaseHub release list -R $repo --limit 100 --json tagName,isDraft,isLatest
    $all=@($releases|ConvertFrom-Json)
    $published=$all|Where-Object {$_.tagName -eq $tag}
    if($published -and !$published.isDraft){throw 'This version is already published. Never overwrite a published release.'}
    $latest=$all|Where-Object {$_.isLatest}|Select-Object -First 1
    if($latest -and [version]$latest.tagName.TrimStart('v') -ge [version]$version){throw 'New version must increase'}
    Invoke-ReleaseGit push --set-upstream origin main
    if(!$remoteTag){Invoke-ReleaseGit push origin "${commit}:refs/tags/$tag"}
    if(!$published){
        Invoke-ReleaseHub release create $tag @upload -R $repo --verify-tag --draft --title $page.Title --notes-file $notes
    }else{
        Invoke-ReleaseHub release upload $tag @upload -R $repo --clobber
    }
    $uploaded=Invoke-ReleaseHub release view $tag --repo $repo --json assets | ConvertFrom-Json
    foreach($item in $assets){
        $asset=$uploaded.assets|Where-Object {$_.name -ceq (Split-Path -Leaf $item)}
        if(!$asset -or $asset.digest -ne ('sha256:'+(Get-FileHash -LiteralPath $item).Hash)){throw "GitHub digest mismatch. Release kept as draft. $item"}
    }
    Invoke-ReleaseHub release edit $tag -R $repo --draft=false --latest --title $page.Title --notes-file $notes
    Invoke-ReleaseHub release view $tag -R $repo --json url,isDraft,tagName
}finally{
    $env:PATH=$beforePath
    $env:HTTPS_PROXY=$beforeProxy
    $env:GIT_TERMINAL_PROMPT=$beforePrompt
    Pop-Location
}
