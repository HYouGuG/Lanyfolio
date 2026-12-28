# 览页 Lanyfolio 开发约定

适用于整个仓库。览页是 Windows x64 本地书签管理器，配套扩展「收藏到览页」支持 Chrome 和 Edge。使用简体中文沟通，界面和文档沿用现有中文术语。项目采用 GPL-3.0-only。

## 接手工作

1. 先运行 `git status --short --branch` 和 `git log -5 --oneline --decorate`，确认分支、最近提交和已有改动。保留用户尚未提交的工作，只暂存本次任务涉及的改动。
2. 日常开发使用 `develop`，`main` 用于公开版本和在线文档。按独立改动提交，说明目的。仅在任务要求时推送、合并、打标签、发布或送审。
3. 先看 [README](README.md) 和 [更新日志](更新日志.txt) 的最新章节。用户操作以 [使用说明](使用说明.txt) 为参考，数据和权限变更要核对 [隐私政策](PRIVACY.md)。当前版本从 `Cargo.toml` 读取，已发布版本查 Git 标签和 GitHub Releases，商店状态以各自后台为准。

## 保护用户数据

- **只开发软件，不直接修补用户的运行数据。** 除非用户明确要求处理具体数据，否则不要改动真实书签库、配置、缓存、注册表或浏览器配置。修复应由软件在正常使用时完成，并用模拟数据覆盖旧版升级路径。
- 每条书签是用户目录中的 `.url` 文件，分类是真实文件夹。隐藏的 `.leafmark` 还保存索引、标签、备注、访问记录、常用分组、回收站和图标缓存。不要通过删除它来重建索引。HTML 导出不包含完整的库数据。
- `Library::load` 会写回索引和分组。测试使用独立临时目录和示例网址。手动试运行时，将程序及所需依赖复制到新的临时目录，启动前在程序旁创建空文件 `portable.flag`，再选一个新的空书签库。便携模式将偏好存入旁边的 `profile`，避免读取默认的 `%LOCALAPPDATA%\Lanyfolio`。
- 便携模式不隔离 Windows 注册表。开启浏览器接入会登记当前用户的 `lanyfolio://` 和本机通信助手。需要真实注册的测试应使用隔离的 Windows 测试账户或虚拟机。
- 不提交个人路径、真实书签、浏览器资料、密钥、账号信息、未脱敏截图和日志。保留 `.gitignore` 的保护，不从 `.build/`、`dist/`、`archive/` 或现有安装目录中收集源码或打包整目录。

## 按功能定位代码

| 要改的内容 | 入口 |
| --- | --- |
| 窗口、单实例、资源嵌入、界面请求 | `src/main.rs` 的 `embedded_html` 和消息循环、`src/desktop.rs` 的 `App::dispatch` |
| 快捷方式、路径校验、扫描、搜索、分类与批量移动 | `src/files.rs`、`src/library.rs`、`ui/folders.js` |
| 常用分组、成员恢复、磁贴位置和尺寸 | `src/groups.rs`、`src/library.rs` 的 `reconcile_moves`、`ui/groups.js` |
| HTML 导入导出、图标、浏览器及用户配置 | `src/exchange.rs`、`src/icons.rs`、`src/browsers.rs` |
| 桌面界面、事件与显示偏好 | `ui/index.html`、`ui/style.css`、`ui/app.js`、`ui/display.js` |
| 扩展弹窗、本机通信、分组输出 | `extension/manifest.json`、`extension/popup.html`、`extension/popup.js`、`src/native.rs`、`src/groups.rs` 的 `for_extension` |
| 中英文界面和帮助 | `ui/i18n.js`、`ui/en.json`、`src/i18n.rs`、`docs/guide.en.txt`、`docs/changes.en.txt`、`extension/_locales/` |

新增界面文案时用 `tr` 翻译应用自身的文本，动态值用占位符传入。不要翻译用户输入或修改路径。同步检查中英文、扩展弹窗、离线帮助和窄窗口。

桌面端使用 Rust、Tao、Wry 和 WebView2。前端为原生 HTML、CSS 和 JavaScript，随程序编译嵌入。修改界面、使用说明或更新日志后需重新编译。调整 `window.ipc.postMessage` 的操作名、参数或返回值时，同时检查 Rust 处理端、前端调用和错误提示。

## 需要保持的行为

- **真实文件与界面一致。** 文件路径复用 `files::checked` 等边界检查，写入沿用现有原子保存方法。移动成功要以磁盘结果为准，部分失败要如实反馈。分类同级排序保持原有颜色，跨父目录移动先确认再执行。「本级」只列直接归属的书签。
- **常用分组引用原书签。** 移出分组不删除快捷方式。不要把路径或网址单独当作永久唯一标识。外部移动、重命名、暂时移出后重新扫描时，只恢复能唯一匹配的关联。保留待匹配和回收站中的引用，避免把同网址的不同副本串联。由软件清理确实无效的引用。
- **保持布局和交互。** 兼顾深浅主题、窄窗口和可拖动侧栏。检查卡片、紧凑、列表三种视图。网址显隐与域名高亮互相独立。分组支持列表和磁贴，保留手动留空、尺寸和排序，扩展同步相应布局。浏览器选择要区分同一浏览器的不同配置。
- **接入最小化。** 扩展使用 Manifest V3、`activeTab` 和 `nativeMessaging`。收藏须经桌面确认。保留手动加载版的公钥，注册和接收请求共用 `src/native.rs` 中的 `ALLOWED_ORIGINS`，只接受已核实的精确来源。权限、联网或数据用途改变时同步检查隐私政策和商店声明。

## 验证改动

在仓库根目录用 PowerShell 7 操作。常规环境为 Windows x64、稳定版 Rust、MSVC Build Tools、Windows SDK、WebView2 和 Node.js 22 以上。无需安装 npm 依赖。

```powershell
cargo test --release --locked
node --test tests/browser.test.cjs
git diff --check
```

如果当前终端找不到 Cargo，且仓库已有 `.build\portable\bin\cargo.exe`、`dlltool.exe` 和依赖缓存，可在当前 PowerShell 会话运行以下命令。其他环境见 README 的「从源码构建」。

```powershell
$env:CARGO_HOME = "$PWD\.build\cargo"
$env:CARGO_TARGET_DIR = "$PWD\.build\target"
$env:PATH = "$PWD\.build\portable\bin;$env:PATH"
$env:RUSTFLAGS = '-C linker=rust-lld.exe -C linker-flavor=ld.lld -C link-self-contained=yes -C dlltool=dlltool.exe'
cargo test --release --locked --offline
```

- 修复问题时补充能复现原问题的测试。文件和分组测试参考 `src/tests.rs` 的 `Temp`，涉及移动或恢复时同时检查磁盘、重新加载后的状态和分组归属。按需运行 README 列出的万条书签、本机浏览器和联网测试。
- Node 测试覆盖界面与扩展逻辑。涉及拖放、菜单、窗口或弹窗时，再用隔离环境检查实际交互。扩展联调按 [打包和联调说明](tools/README.md) 分别验证手动版和可用的商店版。
- 交付前检查 `git diff --cached --check` 和 `git status --short --branch`，说明改动、验证结果、未测试项及原因。工作流改变时及时修订本文件。

## 准备发布时

1. 使用 `vX.Y.Z` 标签。**常规迭代以最近一次已发布版本为准，只将最后一位 Z 加 1，例如 `v0.1.1` → `v0.1.2`。即使新增功能，除非用户明确指定，也不得变更 X 或 Y。** 普通开发提交不自动升级版本。首个公开版为 `v0.1.0`，商店扩展从桌面端 `v0.1.1` 起兼容。
2. 同步 `Cargo.toml`、`Cargo.lock` 中自身包的版本、扩展的 `version` 与 `version_name`、使用说明、更新日志、README 和 `docs/` 相关页面。保留旧版历史和实际最低兼容版本。离线文档按 `【章节标题】` 分段，更新日志首章用 `【vX.Y.Z　标题】`，版本与标题间为全角空格。
3. 桌面包用 `.\package.ps1`，缓存齐全可加 `-Offline`。商店包用 `.\tools\package-extension.ps1`，默认输出到 `dist/store/v<版本>/`。两者都打包 `zh_CN` 和 `en` 语言文件，仅商店包移除公钥。开发验证时用 `-OutputDirectory` 指定独立的测试输出目录。
4. 核对包内文件、第三方许可、对应源码和 SHA-256。保留旧版标签和附件。中英文介绍页为 `docs/index.html`、`docs/en.html`，图文版为 `docs/软件介绍.md`、`README.en.md`。涉及软件界面的宣传图须用对应版本、对应语言的实际界面渲染，只使用示例数据，逐张核对布局和控件。送审前确保兼容的桌面端已可下载，分别记录两家商店的审核和上架结果。
