# 览页 Lanyfolio

独立运行的 Windows x64 本地网页书签管理器。Rust 管理文件、索引、窗口、浏览器协议及导入导出。界面用 Wry 和系统 WebView2 渲染，HTML、CSS、JavaScript 资源在编译时嵌入程序。没有本地 HTTP 服务，也不依赖在线界面。

可直接运行 [览页.exe](dist/览页/览页.exe)，也可以完整解压 [Windows 发布包](dist/Lanyfolio-Windows-x64.zip)。详细步骤见 [使用说明](使用说明.txt)。

## 开发和编译

使用 64 位 Windows 和 Rust stable 1.89 或更高版本，建议安装 MSVC 工具链、Visual Studio C++ Build Tools、Windows SDK 及 WebView2 Runtime。GNU 构建可配合 LLVM-MinGW 的 dlltool 和 windres。打包脚本能识别 .build 内的本地 GNU 工具链，也能直接使用 PATH 中的 Cargo。

未安装开发工具时，可以在项目目录的 PowerShell 7 中先运行 `.\prepare-build.ps1`，它会下载并校验固定版本的 Rust 安装器和 LLVM-MinGW 到 .build，工具环境只在当前会话生效。运行已编译的程序不需要这一步。

在同一个 PowerShell 7 会话中运行

~~~powershell
cargo test --locked --release
cargo clippy --locked --release --all-targets -- -D warnings
node --test tests/browser.test.cjs
.\package.ps1
~~~

脚本会把程序、扩展、使用说明和依赖声明放入 dist/览页 并生成 ZIP。GNU 版要将与编译依赖匹配的 WebView2Loader.dll 放在 EXE 旁，脚本会自动从 Cargo 依赖中复制。MSVC 版本使用静态加载器。若本机有完整依赖缓存，可以运行 .\package.ps1 -Offline。

Node 只用于扩展模拟测试和重新生成应用图标，不是运行时依赖。图标源程序为 assets.cjs，执行 node assets.cjs 可重新生成。大型测试会在系统临时目录创建一万个实际快捷方式，完成后自动删除该测试目录。

~~~powershell
cargo test --release --locked scale -- --ignored --nocapture
~~~

## 实现说明

- src/browsers.rs 读取 Windows StartMenuInternet 中的桌面浏览器，提取可执行文件图标。界面只提交浏览器序号，后端解析已存书签并为多配置的 Edge、Chrome、Brave 和 Vivaldi 添加对应的 --profile-directory 参数。
- ui/display.js 管理浏览器图标浮层、深浅主题、图标尺寸和侧栏宽度。外观配置保存在应用配置目录内的 appearance.json。

- ui/folders.js 从完整的分类路径构建树形目录。分类树、顶部路径和书签卡片共用一份配色，展开、折叠和筛选时保持一致。颜色只用于显示，不写入快捷方式或书签索引。
- src/files.rs 负责文件名、路径、URL、快捷方式编码和同目录临时文件写入。
- src/library.rs 维护书签库、分类、回收站、查询和分页。打开时扫描实际文件，按修改时间和大小复用索引。普通视图每页 60 条，支持卡片、紧凑和列表三种布局。
- src/groups.rs 和 ui/groups.js 管理「常用分组」。每个书签库的 `.leafmark/groups.json` 存放组名、分组所在列及有序的成员编号，编号保存在 `.leafmark/index.json` 的对应书签上。首次加入分组时才分配编号。分组同时保存每个成员的相对路径和完整网址，索引丢失时可据此重新关联。旧分组在载入时自动补全对应信息并清除无来源、无索引记录的孤立编号。各分组始终展开并独立分页，每组每页 30 条。删除分组或移出组内书签不会删除快捷方式。备份时应同时保存两个文件，浏览器 HTML 导出不包含常用分组。
- src/exchange.rs 使用 HTML 词法分析器读写 Netscape 书签格式。
- src/icons.rs 按主机名读取当前库的 `.leafmark/icons` 目录。更新时由四个后台线程使用 WinHTTP 获取站点图标，缺少常规 favicon 时解析首页的图标链接。WebView2 将图像解码后输出 最大 96 × 96 的 PNG，写入前再次校验当前库、书签和主机名。点击书签图标更新单个站点，顶部按钮更新当前页。自动补全缺失图标默认关闭。
- tools/cache_edge_icons.py 可按已有书签的主机名，从本机 Edge 的 Favicons 数据库复制已缓存的 PNG。参数为 `--library` 和 `--user-data`，默认只显示匹配数量，`--apply` 仅补充缺失文件。工具不随应用分发。
- src/desktop.rs 处理文件选择、打开浏览器、协议注册和界面命令。src/main.rs 负责独立窗口、单实例转发和顺序执行文件操作的后台线程。
- extension 目录为 Chromium Manifest V3 扩展，使用 activeTab 取得用户主动选择的网页。通过 nativeMessaging 与 src/native.rs 通信，固定扩展 ID，需要开启浏览器接入。只返回常用分组名与网页标题、网址。旧版扩展升级时需移除后重新加载。ui/app.js 中还包含书签栏按钮脚本。
- 窗口配置默认存入 %LOCALAPPDATA%\Lanyfolio。需要隔离测试时，可在程序旁新建空文件 portable.flag，配置会改存到同目录的 profile 文件夹。该模式下仍请使用单独的测试书签库，避免同时写入同一个目录。
- 文件夹下的 .leafmark/index.json 作为元数据索引。正常切换库和退出均保留 .url 和索引文件。若索引损坏，程序会备份损坏内容并尝试从快捷方式重建。仅靠 .url 文件无法恢复访问记录、标签、星标和备注。

## 从旧版迁移

览页 0.0.1 首次启动会沿用旧版本已选择的本地书签目录和视图偏好。为使原有标签、星标和回收站继续可用，书签库内的元数据目录仍名为 `.leafmark`。浏览器接入现在使用 `lanyfolio://`，使用新版扩展时请在「浏览器助手」中开启接入。

tools/import_edge.py 是本次迁移所用的本地工具，使用 Python 3.12 读取 Edge 的 Default、Profile 1、Profile 2 三个配置的 Bookmarks 文件和本地显示名称。它按来源保留收藏夹、重复项、标题和添加时间。只有空书签库可以执行写入。默认仅检查数量，`--apply` 用于导入，`--verify` 用于在导入后核对文件。核对时必须使用同一时点的源文件和未编辑的书签库。程序发布包不含个人书签。

应用图标由 assets.cjs 中的自定义路径生成。它同时更新扩展图标、Windows 资源、欢迎页标志及 ui/lanyfolio.svg。

## 版本管理

测试版从 v0.0.1 开始递增。v0.0.2 引入本机通信与多配置，v0.0.3 改进右键菜单、插件和分组自动恢复。v0.0.4 修复设置中的版本显示并统一窗口控制图标。v0.0.5 增加分类拖动排序及带确认的跨层移动。v0.0.6 支持目录重建后按唯一网址恢复常用分组。v0.0.7 增加独立分组恢复信息及失效关联清理。v0.0.8 增加分类图标选择器、稳定排序配色、分组内拖动、书签框选和新建书签图标获取，并简化设置页。v0.0.9 支持分组跨列拖动和自动排布，精简扩展界面并将分类箭头移至右侧。v0.0.10 优化域名高亮，新增隐藏网址和域名高亮开关。v0.0.11 为常用分组增加独立磁贴布局和四种书签尺寸。v0.0.12 增加常用分组浏览器拖放栏及本机浏览器排序。v0.0.13 支持分组磁贴按格定位、保留空位并同步扩展。v0.0.14 修复分组菜单无法打开的问题，支持右键分组空白处。正式发布须经用户确认后才可升级至 1.0。发布时同步更新 Cargo.toml、Cargo.lock、extension/manifest.json 与使用说明，设置页版本从 Cargo 读取。运行 Rust 与 Node 测试、打包、检查文件后提交并添加同名 vX.Y.Z 标签。构建缓存、发布目录和归档不加入版本库。

暂时移出库的常用分组成员保留在 index.json 的 .leafmark/missing/ 保留键下。该键不对应物理文件，桌面与插件都排除这些记录。恢复时先按原路径与 URL 唯一匹配，再按 URL、修改时间及大小唯一匹配。如仍未匹配，按完整 URL 在未匹配的分组成员和全部活动书签间做一对一匹配，仅恢复编号，不替换新书签的备注、标题和访问记录。不会推断旧版本已经丢失的 ID。

每个书签库的 .leafmark/folder-order.json 保存相对目录排序，只有同级目录彼此比较顺序。跨层移动需确认，后端验证路径、目标冲突、层级和书签库，再移动整个目录并更新索引。
