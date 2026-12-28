# 览页 Lanyfolio

[**English**](README.en.md) · 简体中文 · [**在线介绍 / Interactive tour**](https://hyougug.github.io/Lanyfolio/)

**Windows x64 本地书签管理器 · v0.1.2 · GPL-3.0-only**

**把几个浏览器里的收藏放在一起，按类别归档，按项目取用，打开时再选浏览器。**

从 Chrome、Edge 或 Firefox 导入收藏，用彩色目录、标签和框选整理。把每天要用的网页排成磁贴，在浏览器扩展里也能直接打开。每个分类都是真实文件夹，每条书签都是 Windows `.url` 快捷方式，关掉览页也能用。

[**在线查看图文介绍 ↗**](https://hyougug.github.io/Lanyfolio/) · [下载 Windows x64 版](https://github.com/HYouGuG/Lanyfolio/releases/latest) · [使用教程](使用说明.txt) · [更新日志](更新日志.txt) · [隐私政策](PRIVACY.md) · [反馈问题](https://github.com/HYouGuG/Lanyfolio/issues)

[![览页的彩色分类树和紧凑书签视图，点击打开交互式图文介绍](docs/images/01-overview.png)](https://hyougug.github.io/Lanyfolio/)

点击封面打开介绍页，可以切换五种界面预览、放大配图。也可以[直接在 GitHub 阅读图文版](docs/软件介绍.md)，或下载主分支并打开 `docs/index.html` 离线查看。

## 开始使用

未设置语言时，览页按 Windows 显示语言选择简体中文或英文。可在欢迎页或「软件设置 → 界面语言」切换。配套的新版扩展在重新打开或刷新时跟随已连接的桌面端。

1. 在[发布页](https://github.com/HYouGuG/Lanyfolio/releases/latest) 下载文件名以 `Windows-x64.zip` 结尾的压缩包并完整解压。需要 Windows x64 和 Microsoft Edge WebView2 运行时。GitHub 的 Source code 压缩包供自行编译使用。
2. 运行 `览页.exe`，选择一个专用书签目录。首次试用可选空目录。已有库请先备份。
3. 在主界面按 **Ctrl + N** 保存网址，或在「软件设置 → 浏览器书签」导入浏览器导出的 HTML。
4. 右键书签将它加入「常用分组」。打开「… → 编辑分组」可把列表切换成磁贴。手册可在欢迎页或软件设置中离线查阅。

## 可以做什么

| 场景 | 操作 |
| --- | --- |
| 在大量收藏中定位网页 | 按标题、网址、标签、分类和备注搜索，按域名或访问次数等排序，检查重复网址 |
| 整理文件 | 展开分支查看本级书签，拖动分类、跨层移动，框选或跨页批量处理，在回收站恢复 |
| 建立常用工具区 | 同一书签加入多组，整组跨列移动。磁贴可改变大小、交换位置、留空或恢复紧凑排列 |
| 选择浏览器 | 悬停选择、右键打开，或把组内书签拖到对应浏览器配置上。可在设置中排序 |
| 调整阅读方式 | 卡片、紧凑、列表视图，深浅主题，侧栏宽度，隐藏网址、域名高亮，网站图标缓存 |
| 迁移数据 | 读写浏览器书签 HTML，单独导入导出显示设置。完整备份请复制书签库及其隐藏目录 |

## 可选浏览器扩展

[从 Chrome 应用商店获取「收藏到览页」](https://chromewebstore.google.com/detail/khjbkmaijhdlgjnofhbblefoalambfdi)。也可以在「软件设置 → 浏览器助手 → 管理接入」复制安装链接，粘贴到指定的 Chrome 配置。Edge 加载项待上架，现可使用随包版。商店版需要桌面端 v0.1.1 或更高版本，商店更新独立审核。

在览页「软件设置 → 浏览器助手 → 管理接入」开启接入。手动安装时，在 Chrome 或 Edge 的扩展管理页启用开发人员模式，加载程序旁的 `extension` 文件夹。每个需要使用的浏览器配置单独安装。同一配置只需启用一份扩展。升级时先退出旧版，如果程序位置改变，请从新版重新开启接入。

在普通网页点击「收藏到览页」，回到桌面确认。弹窗可直接打开常用分组中的网页，磁贴布局跟随桌面端。主窗口关闭时也能读取已保存的分组。另有书签栏按钮和粘贴网址两种入口。

## 数据和权限

详见[桌面端与扩展隐私政策](PRIVACY.md)。反馈问题时请使用示例网址，遮盖个人路径和账号。

- 不需要账号。程序在本机保存明文数据。书签库内的 `.leafmark` 包含标签、备注、访问记录、回收站、缓存、分组与索引。退出程序后复制整个库即可完整备份。HTML 导出只适合交换书签，分享前检查私人网址和备注。
- 新建书签会尝试获取网站图标，手动更新和可选的浏览自动补全也会联系网站。网站可看到网络连接。没有联网时仍可管理本地书签。
- 接入功能在当前用户下登记 `lanyfolio://` 及本机通信助手。扩展只申请 `activeTab` 和 `nativeMessaging`，通过助手读取常用分组中的网页与布局、主题及部分缓存图标。可关闭接入并移除扩展。
- 本机偏好默认位于 `%LOCALAPPDATA%\Lanyfolio`。请勿提交个人书签、浏览器配置、备份、包含私人网址的截图或日志。

## 从源码构建

在 Windows x64 上使用当前稳定版 Rust、MSVC C++ Build Tools、Windows SDK 与 WebView2 运行时。需要 Node.js 22 或更新版本运行界面测试。运行发布包无需 Rust 或 Node.js。

~~~powershell
cargo test --locked --release
node --test tests/browser.test.cjs
.\package.ps1
~~~

脚本生成 `dist/览页` 与 `dist/Lanyfolio-Windows-x64.zip`。已缓存依赖时可加 `-Offline`。也支持 Windows GNU 工具链，需可用的 dlltool。GNU 版随包附带匹配的 WebView2Loader.dll。使用 PowerShell 7 可选运行 `.\prepare-build.ps1` 下载并校验项目指定的 GNU 工具链。

以下测试默认跳过。第一项在独立临时目录生成一万个真实快捷方式。第二项读取本机已注册浏览器。第三项需要访问 Rust 官网。

~~~powershell
cargo test --release --locked scale -- --ignored
cargo test --release --locked local_browser_icons -- --ignored
cargo test --release --locked online_icon -- --ignored
~~~

## 源码导航

- `src/` 为 Rust 桌面程序，负责文件、索引、查询、常用分组、浏览器选择、图标和本机通信。
- `ui/` 为编译时嵌入的 HTML、CSS、JavaScript 和图标。修改后需重新编译。
- `extension/` 为 Chrome 和 Edge 共用的 Manifest V3 扩展。更换扩展标识时要同时检查本机助手允许的来源。
- `tools/package-extension.ps1` 生成单独的商店提交包。维护者请阅读[扩展打包和联调说明](tools/README.md)。
- `tests/` 为 Node.js 测试。Rust 测试位于 `src/tests.rs` 和对应模块。请用模拟书签复现问题。
- `使用说明.txt` 和 `更新日志.txt` 同时用于应用内帮助和发布包。以【章节标题】分段。

## 许可证

览页采用 [GNU General Public License 第 3 版](LICENSE)（SPDX 标识 `GPL-3.0-only`）。第三方组件的声明随 Windows 包中的 `THIRD_PARTY.txt` 提供。
