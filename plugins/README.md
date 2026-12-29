# PP 灵动岛官方插件

## 安装与停用

灵动岛核心提供窗口、主题、菜单、设置、更新、插件管理和共用的输入与截图工具。首次启动时只有核心。用户进入「设置 → 插件 → 插件广场」选择功能，确认后才会应用并重启。启用列表与菜单可见性分别保存，隐藏一个板块不会停止提醒。停用会停止加载该插件的界面逻辑、服务和专属快捷键，卸载保留个人数据。

九个插件是主页、音乐、互传、搜索、待办、翻译、记忆、邮箱和 2FA。默认组合是 [catalog.json](catalog.json) 中的 `defaults`。许愿收件人由 `wishEmail` 配置。该地址会随官方目录公开，只需填收件地址。客户端创建邮件草稿，由用户确认发送。

## 添加一个独立页面

当前插件 API 为 1。插件和主界面共用脚本环境，只有官方审核、签名的代码可以运行。独立页面能用下面的方式增加，涉及新 Windows 权限、原生服务或系统快捷键时还需更新核心。

1. 向 `catalog.json` 的 `plugins` 追加一条记录。插件 ID 以小写字母开头，长度 2 到 32 个字符，后续可以是小写字母、数字或连字符。请避开现有插件和页面元素的 ID。
2. 新建 `plugins/focus/`，加入 `plugin.json`、`extension.js` 和可选的 `extension.css`。为 CSS 选择器加上 `#focus` 前缀。
3. 在隔离环境检查新插件单独启用、与其他插件组合、旧版升级与停用行为。随下一次官方版本一起签名发布。用户刷新官方目录后即可看到新插件。

目录记录示例

```json
{"id":"focus","name":"专注","summary":"显示今日的专注目标。","category":"效率","keywords":"目标 计划","icon":"box"}
```

`plugins/focus/plugin.json`

```json
{"id":"focus","version":"1.0.0"}
```

`plugins/focus/extension.js`

```js
PPIsland.register('focus', {
  path: 'M5 5h14v14H5zM9 12l2 2 4-4',
  mount(panel) {
    panel.textContent = localStorage.getItem('focus.goal') || '点击插件设置写下目标';
  },
  settings(panel) {
    const goal = document.createElement('input');
    goal.placeholder = '今天要完成什么';
    goal.value = localStorage.getItem('focus.goal') || '';
    goal.onchange = () => {
      localStorage.setItem('focus.goal', goal.value);
      panel.textContent = goal.value;
    };
    panel.replaceChildren(goal);
    goal.focus();
  }
});
```

## 构建与校验

- `desktop/plugin-ui.cjs` 生成桌面核心模板与现有插件的脚本和样式。`desktop/plugin-packages.ps1` 编译并分发原生依赖，邮箱库只进入邮箱插件。新增页面用上面的独立目录即可。
- 在项目根目录执行 `pwsh -File desktop/build.ps1`，再运行 `node desktop/test/plugins.cjs`。页面测试需要 Playwright 和 Chromium，支持用 `PW_CHROMIUM` 指定可执行文件。
- 发布者在配有项目签名密钥的环境中运行 `pwsh -File tools/Prepare-Release.ps1 -UseExistingBuild`。脚本生成 `artifacts/v版本号/PPIsland-plugins.json` 和 `PPIsland-plugin-插件ID.zip`，并纳入 SHA256SUMS.txt。勿将私钥、个人配置或测试数据加入仓库。
- 运行 `pwsh -File desktop/build.ps1 -TestPlugins`，用隔离配置验证已签名产物与 WebView2。该测试默认从本地发行目录读取包。正式发布时安装包、更新清单、插件目录和各插件包需要位于同一版本的 GitHub Release。
- 客户端只从本项目 GitHub Releases 下载目录和安装包。用客户端内置公钥验证目录签名，核对包长度、摘要、ID 和版本，再按启用列表组合页面。首次安装或更新失败时，旧组合继续有效。

当前用户的插件选择、安装包和签名收据保存在 `%LOCALAPPDATA%\PPIsland\Plugins`，独立于界面排序和各插件的业务数据。新版本更新保留选择，不会默认下载安装新功能。
