#requires -Version 7.2
# GitHub-only presentation. The updater consumes the original plain-text notes.
param([Parameter(Mandatory)][ValidatePattern('^v[0-9]+\.[0-9]+\.[0-9]+$')][string]$Tag)
$ErrorActionPreference='Stop'
$changes=(Get-Content -Raw -LiteralPath "$PSScriptRoot/../docs/releases/$Tag.md").Trim()
$header=@'
## [⬇ 下载 PP灵动岛主程序 · Windows 11 x64（EXE）](https://github.com/alishawnryan/PPIsland/releases/download/{tag}/PPIsland-Setup-x64.exe)

**首次安装只需点击上方链接**，运行 `PPIsland-Setup-x64.exe`。打开「设置 → 插件 → 插件广场」，选择需要的功能，或一键选择主页、音乐、互传和搜索。

已安装的用户可在「设置 → 更新」中检查更新。下方的插件 ZIP、预览 HTML 和更新清单无需手动下载。

## 本次更新
'@
[pscustomobject]@{
    Title="PP灵动岛（PPIsland）$Tag · Windows 11 x64 安装包"
    Body=$header.Replace('{tag}',$Tag)+"`n`n"+$changes+"`n"
    Labels=@{
        '00-PPIsland-Setup-x64.exe'='⬇ 下载 PP灵动岛主程序 · Windows 11 x64 安装包（.exe）'
        'PPIsland-Setup-x64.exe'='自动更新用 · 与首项安装包相同，无需重复下载（PPIsland-Setup-x64.exe）'
    }
}
