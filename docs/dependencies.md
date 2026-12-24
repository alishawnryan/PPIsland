# 组件与许可说明

- 应用界面使用 Microsoft Edge WebView2。构建脚本从 NuGet 获取指定版本的 Windows SDK 组件，安装目录内附 LICENSE.txt 和 NOTICE.txt。
- 邮箱、微软账户和动态码使用 MailKit、MimeKit.Core、Microsoft.Identity.Client、Otp.NET 等组件。版本和下载摘要见 [依赖清单](../desktop/mail-packages.json)，构建时将许可信息汇入 NOTICE.txt。
- 世界时钟的城市目录使用 [IANA tzdb 2025b](https://github.com/eggert/tz/blob/2025b/zone.tab) 的时区标识和地区代码，以及 [Unicode CLDR 47](https://github.com/unicode-org/cldr-json/tree/47.0.0/cldr-json/cldr-dates-full/main/zh) 的中文城市名。[目录文件](../desktop/vendor/clock-cities.js)含 Unicode 许可全文。时差和夏令时由本机 WebView2 的 Intl.DateTimeFormat 计算。
- 二维码生成使用 Kazuhiko Arase 的 [qrcode-generator](../desktop/vendor/qr/MIT.txt)。测试解码使用 [jsQR](../desktop/vendor/qr/LICENSE)，不随桌面程序打包。
- 桌面程序通过 Windows 自带的 UI Automation 类型库生成接口。离线样稿的壁纸来自构建者本机，不包含在仓库和桌面安装包中。

第三方组件适用各自许可。本仓库尚未为项目自有代码指定开源许可证。
