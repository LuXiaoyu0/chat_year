# 聊天年度报告

把本机微信里的这一年，变成可分享的年度报告和海报。

> [!WARNING]
> **非腾讯官方产品，与腾讯公司无关。** 本项目仅用于处理用户本机且用户有权访问的数据，不代表微信官方能力；使用前请自行确认所在地法律、微信软件许可协议和组织合规要求。

网页本身不直接读取微信数据库。用户先运行一个 Windows 本地读取器，只读微信 4.x 本地数据库并在电脑上完成统计；随后把不含消息正文的 `native-report.json` 导入静态网页即可。

```text
微信官方数据库 → 本地读取器 → 统计 JSON → 公网静态网页 → 年度报告 / 海报
```

## 为什么需要本地读取器

浏览器没有权限读取微信安装目录里的 SQLCipher 数据库，也不能跨进程拿到解密密钥。所谓“纯网页直接读取微信”在正常浏览器安全模型下做不到。

因此这里采用两段式方案：

1. 本地读取器负责读数据库、解密、统计，并立即清理临时文件。
2. 公网网页只接收聚合结果，负责可视化、年度故事和海报导出。

这样既能读取微信原生文件，又不需要把数据库或真实聊天正文上传到服务器。

## 功能

- 直接支持 Windows 微信 4.x 原生数据库
- 自动识别微信数据目录和最近活跃账号
- 主报告只统计好友私聊，并忽略公众号和文件传输助手
- 统计好友消息总数、收发数、活跃天数、单聊好友数
- 生成好友私聊的星期 × 小时热力图、消息类型、好友排行和年度关键词
- 生成峰值日、最长连续聊天、文字字数、群聊消息和月度好友
- 导入一份或多份 `native-report.json`
- 支持多账号、多年份
- 10 页沉浸式年度故事，采用深色霓虹视觉，支持按钮、键盘和左右滑动切换及分层入场动画
- 一次下载 10 张 1080 × 1440 PNG 分享海报包，采用深色渐变、霓虹数据图形和大字排版
- 生成无需后端的报告分享链接
- 保留对旧 WeFlow-Lite JSON 的兼容导入
- 静态部署，不需要后端、数据库或登录系统

## 本地运行网页

需要 Node.js 24+。

```bash
npm install
npm run dev
```

生产构建：

```bash
npm run build
npm run preview
```

`dist/` 是最终静态产物。不能直接双击 `dist/index.html`，请通过 HTTP 静态服务器打开。

## 运行本地读取器

源码位于 `native-reader/`。用户下载的压缩包已经放在：

```text
public/downloads/chat-yearbook-reader.zip
```

校验值：`public/downloads/chat-yearbook-reader.zip.sha256`

普通用户不需要安装 Node.js 或 Python。首次双击 `start-reader.bat` 时，启动脚本会从 Node.js 和 Python 官方源（或国内镜像）下载经过 SHA-256 校验的便携运行时，并缓存到：

```text
%LOCALAPPDATA%\ChatYearbook\runtime
```

不需要管理员权限，也不会修改系统环境变量。下载过的运行时下一次会直接复用。

请先把压缩包完整解压，再双击解压目录里的 `start-reader.bat`；不要在 Windows 的 ZIP 预览窗口中直接双击它。

本地源码运行示例：

```powershell
node native-reader/reader.mjs `
  --db-dir "D:\下载\xwechat_files\<账号目录>\db_storage" `
  --year 2025 `
  --output "$env:TEMP\native-report.json"
```

完整说明见 [`native-reader/README.md`](native-reader/README.md)。

## 更新读取器压缩包

修改 `native-reader/reader.mjs`、`sqlcipher.js` 或启动脚本后，重新打包：

```powershell
New-Item -ItemType Directory -Force public\downloads | Out-Null
Compress-Archive -Force `
  -LiteralPath native-reader\reader.mjs, `
    native-reader\sender-identity.mjs, `
    native-reader\keyword-filter.mjs, `
    native-reader\sqlcipher.js, `
    native-reader\wxkey.py, `
    native-reader\LICENSE, `
    native-reader\README.md, `
    native-reader\THIRD_PARTY_NOTICES.md, `
    native-reader\start-reader.bat, `
    native-reader\start-reader.ps1 `
  -DestinationPath public\downloads\chat-yearbook-reader.zip
```

压缩包只能包含上述源码和说明，不能包含数据库、密钥、临时报告或用户数据。

## 部署到公网

项目是纯静态 Vite 应用，可部署到 Vercel、Cloudflare Pages、GitHub Pages 或任意 HTTPS 静态服务器。

### Vercel

1. 把项目推到 GitHub、GitLab 或 Bitbucket。
2. 在 Vercel 导入仓库。
3. Framework Preset 选择 `Vite`。
4. Build Command 填 `npm run build`，Output Directory 填 `dist`。
5. 部署。仓库中的 `vercel.json` 已配置静态构建和安全响应头。

### Cloudflare Pages

- Build command：`npm run build`
- Build output directory：`dist`
- `public/_redirects` 会随构建进入 `dist/`

### GitHub Pages

项目设置 `base: './'`，支持根域名和子路径。仓库已包含 `.github/workflows/deploy-pages.yml`：

1. 在仓库 Settings → Pages 中把 Source 设为 **GitHub Actions**。
2. 推送到 `main` 或 `master`，工作流会先运行测试和构建，再发布 `dist/`。
3. 也可以手动运行 `Deploy Chat Yearbook` 工作流。

手动上传文件的步骤见 [`docs/GITHUB_UPLOAD.md`](docs/GITHUB_UPLOAD.md)。

## 支持范围

- Windows 微信 4.x
- Windows 10/11（内置 PowerShell 5.1+）
- 首次运行需要网络下载便携运行时；无需安装 Node.js/Python，后续可离线复用
- 微信必须登录并保持运行
- 当前实测环境：微信 4.2.0.53

微信更新可能改变数据库结构或内存中的密钥布局。读取器不会猜测统计结果；无法通过数据库 HMAC 校验时会停止并报错。

## 隐私边界

- 微信数据库只在访问者电脑上读取。
- 网页没有报告上传接口、云同步或登录系统；聊天报告不会发送到任何服务器。
- 配置百度统计后，网站发送页面路径、来源、设备信息和按钮事件名称；报告正文、昵称和关键词不会发送。分享链接 `#` 后的报告数据会在统计脚本加载前从地址栏移除。
- 默认报告不含消息正文，但包含好友昵称和关键词；可使用 `--anonymize` 隐藏好友信息。
- 分享链接把报告数据放在 URL fragment 中，不经过服务器；链接仍可能包含昵称和关键词，分享前请先确认或使用匿名报告。
- 静态托管平台只能看到普通网页请求，不会收到数据库或统计报告。

## 访问统计

当前 GitHub Pages 已配置百度统计，适合国内网络访问。统计脚本只发送页面访问和按钮事件，不包含聊天报告、昵称或关键词。

如果你 fork 本项目并部署自己的网站，在 GitHub 仓库的 `Settings → Secrets and variables → Actions → Variables` 新建：

```text
Name:  VITE_BAIDU_TONGJI_ID
Value: 百度统计 hm.js 后面的站点 ID
```

百度统计会使用 Cookie，因此网页隐私说明已经同步披露。统计代码会尊重浏览器 Do Not Track。

重新运行 `Deploy Chat Yearbook` 工作流后生效。自动记录页面访问，并统计以下事件：

- `download_reader`
- `report_import_success`
- `report_generated`
- `download_poster`
- `share_report`
- `shared_report_view`

## Native report format

```json
{
  "format": "chat-yearbook-native-v3",
  "account_id": "16-char-hash",
  "account_label": "我的微信",
  "generated_at": "2026-12-08T00:00:00.000Z",
  "data_quality": {
    "self_identity_resolved": true,
    "failed_message_dbs": []
  },
  "reports": [
    {
      "year": 2025,
      "totalMessages": 100,
      "sentMessages": 40,
      "receivedMessages": 60,
      "unknownDirectionMessages": 0,
      "senderResolutionCounts": {
        "resolved": 120
      },
      "peakDay": {
        "date": "2025-03-08",
        "count": 42
      },
      "longestStreak": 12,
      "sentCharacters": 1234,
      "receivedCharacters": 5678,
      "groupMessages": 20,
      "topGroups": [
        {
          "id": "group-1",
          "name": "项目群",
          "count": 18,
          "sent": 6,
          "received": 12
        }
      ],
      "friendMessages": 100,
      "friendActiveDays": 20,
      "groupActiveCount": 2,
      "groupActiveDays": 10,
      "groupActiveSpeakers": 8,
      "monthlyTopFriends": [
        {
          "month": 1,
          "id": "friend-1",
          "name": "小林",
          "count": 50
        }
      ],
      "activeDays": 20,
      "activeConversations": 3,
      "directFriendCount": 3,
      "heatmap": [[0]],
      "typeCounts": [],
      "topFriends": [],
      "keywords": []
    }
  ]
}
```

`heatmap` 必须是 `7 × 24` 数组。`totalMessages`、收发数、热力图、类型、关键词和好友排行均只统计好友私聊；群聊消息只进入 `group*` 和 `topGroups` 字段；公众号及文件传输助手消息不会进入报告。`data_quality` 和 `senderResolutionCounts` 用于标记身份映射和数据库读取质量；示例中的数字均为合成数据，仅说明格式。

## 验证

```bash
npm run check:public
npm test
npx tsc --noEmit
npm run build
```

GitHub Actions 部署前会运行 `npm run check:public`，拦截真实报告、数据库、密钥、日志和异常压缩包进入仓库。测试数据均为合成数据，不包含真实聊天内容。

## 不逆向 WeFlow-Lite

项目不包含、复制或逆向 WeFlow-Lite 的源码、加密内核、素材和品牌。原生读取链路来自独立的 MIT 许可参考实现，详见 [`native-reader/THIRD_PARTY_NOTICES.md`](native-reader/THIRD_PARTY_NOTICES.md)。

## 首版限制

- 仅支持 Windows 微信 4.x
- 暂不支持手机聊天记录、云端备份和跨设备同步
- 不提供好友详情页、全文搜索或原始聊天浏览
- 关键词提取结果仅供娱乐
- 微信升级后可能需要适配密钥读取逻辑

## 开源许可

本项目自身代码采用根目录 [`LICENSE`](LICENSE) 中的 MIT License。读取器参考实现相关部分采用 [`native-reader/LICENSE`](native-reader/LICENSE) 中的第三方 MIT License，详见 [`native-reader/THIRD_PARTY_NOTICES.md`](native-reader/THIRD_PARTY_NOTICES.md)。
