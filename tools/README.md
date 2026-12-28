# 扩展打包和联调

`main` 保留公开版本和在线文档，`develop` 用于下一个版本。桌面程序附带的手动加载版与商店签名版可能拥有不同的扩展 ID。更换文件夹或更新软件时，请保留手动加载版的公钥，以便已有用户继续使用。

## 生成商店提交包

在仓库根目录使用 PowerShell 7 运行以下命令。

```powershell
node --test tests/browser.test.cjs
cargo test --release --locked
.\tools\package-extension.ps1
```

脚本只打包清单、中英文语言文件、弹窗、图标、许可证和隐私说明，并从商店清单中移除手动加载版的公钥。两种包共用 `_locales/zh_CN` 和 `_locales/en` 下的名称与说明，默认语言为 `zh_CN`。商店包在 `dist/store/v<版本>/` 下，旁边的 SHA-256 文件用于本地核对。开发自测时加 `-OutputDirectory .build/store-preview`，避免覆盖同版本发布文件。不要把桌面程序、宣传图或书签库一并上传。

检查两种浏览器语言下的扩展名称和未连接提示。连接新版桌面端后，切换「软件设置 → 界面语言」，重新打开弹窗或点刷新，确认标题、按钮和空状态同步切换，用户输入保持原文。

两家商店的[中英文商品详情和测试步骤](store-listings.md)需在原项目后台分别填写。切换语言核对名称、简短说明、详细介绍及配图，等待各家审核。Edge 原提交通过后，先核实公开页和扩展 ID，再替换软件及介绍页中的待上架提示。

## 核对两家商店的连接

1. 先在 [Chrome 开发者后台](https://chrome.google.com/webstore/devconsole) 和 [Edge 合作伙伴中心](https://partner.microsoft.com/dashboard/microsoftedge/public/login) 分别创建草稿。核实每个渠道签名后的扩展 ID，不能用提交编号或产品编号代替。
2. 在 `src/native.rs` 的 `ALLOWED_ORIGINS` 中为每个核实过的 ID 加入一项 `chrome-extension://<扩展 ID>/`。保留原来的手动加载版，相同的来源只写一次。不要加入通配符。桌面端注册本机助手和接收浏览器请求时都使用这份列表。
3. 重新运行上面的测试。按主说明构建 Windows 包，使用临时书签库启动新版本。如果安装路径改变，在「软件设置 → 浏览器助手」重新开启接入。
4. 分别测试手动加载版和可用的商店测试版。用示例网页核对确认保存、取消保存、列表与磁贴、在当前浏览器配置中打开网页、关闭桌面主窗口后刷新分组。关闭浏览器接入后，扩展应显示连接提示，不能继续读取分组。
5. 上架前确认兼容的桌面安装包可下载，检查商店中的最低版本说明、权限用途、隐私政策和审核步骤。不要覆盖旧版本的发布附件。

参考 [Chrome 的扩展 ID 说明](https://developer.chrome.com/docs/extensions/reference/manifest/key) 和 [Edge 本机通信说明](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/native-messaging)。
