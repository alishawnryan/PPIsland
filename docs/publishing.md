# 发布 Windows 版本

本项目使用 [GitHub Releases](https://github.com/alishawnryan/PPIsland/releases) 分发安装包。普通用户不用登录 GitHub。客户端仅在用户点击检查时读取正式版本的签名清单。

每个版本都在对应的 `docs/releases/v版本号.md` 中写明功能变化、操作入口、修复和升级提示。首段先说明用户最关心的变化。发布脚本将同一份文字写入客户端签名更新清单和 GitHub 正式版说明。仓库首页的「更新记录」链接会自动跟随最新正式版。发布完成后，核对 Latest 页面的更新说明、六个附件和上一版客户端的实际检查与下载结果。

## 发布步骤

在原发布电脑上使用当前 Windows 用户、PowerShell 7.2 或更高版本、Git、[GitHub CLI](https://cli.github.com/)、Playwright 和 Chromium，并满足根目录的构建条件。

1. 将 `desktop/ReleaseVersion.cs` 中的版本号递增为三段数字，例如 `0.4.8`。在 `docs/releases/v0.4.8.md` 写本次更新说明。程序、安装器和发布脚本共用一个版本号。
2. 完成构建和测试，检查变更，将要公开的文件提交至本地 main 分支。发布脚本要求工作区干净。不要提交密钥、授权文件、测试缓存或个人数据。
3. 在项目根目录运行以下命令。脚本会检查账号、远端、历史和版本号，生成安装包并验证签名，推送 main 和版本标签，上传草稿附件。核对服务端的六个文件摘要后才发布为最新正式版。

```powershell
pwsh -File .\tools\Publish-Release.ps1
```

首次需要新建公开仓库时，使用 `-CreateRepository`。仅在当前提交对应的安装包已构建且经过测试时才使用 `-UseExistingBuild`。同一正式版不会被覆盖。发布中断时，先检查远端标签与草稿，确认与本地提交一致后可重新运行。发布后可访问 [最新版本](https://github.com/alishawnryan/PPIsland/releases/latest)，并在已安装的旧版中检查更新。

## 版本文件

- `PPIsland-Setup-x64.exe` 是完整安装包。
- `PPIsland-update.json` 包含版本、仓库、安装包大小、SHA-256 与说明，使用签名封装。
- `PPIsland-Navigation.html`、`PPIsland-Themes.html` 和 `PPIsland-Trio.html` 为离线交互预览，均由发布脚本从源码重新生成。
- `SHA256SUMS.txt` 供手动校验安装包、签名清单与三份预览。

程序从 GitHub 的 latest/download 地址获取清单，公钥固定在程序资源中。校验通过后只从对应版本标签下载固定文件名的安装包。用户确认安装时会再次核对文件，安装器确认当前安装路径与版本后发出就绪信号，原程序退出，安装器完成替换并启动新版本。若手动安装了更高版本，旧包不会自动覆盖。

## 签名与迁移

发布私钥由 Windows 当前用户保护，位于 `%LOCALAPPDATA%\PPIsland-Publisher\update-signing.key.dpapi`。请保留原 Windows 账户和可恢复的发布环境。此文件依赖当前用户的数据保护密钥，单独复制到新机器无法保证可恢复。项目中只有公钥。请勿上传私钥、用户配置或任何 GitHub 令牌。

普通构建和测试不需要私钥。如果维护者另建独立分支发行，请先替换仓库标识与公钥，建立独立信任关系。丢失原发布密钥后无法给现有客户端签发更新，需手动安装带新公钥的可信版本。应用内更新签名与 Windows Authenticode 签名分别处理。
