# 微信聊天年度报告网页版设计

**日期：** 2026-12-08

## 目标

做一个可部署到公网的纯静态网页。用户先用 WeFlow-Lite 导出聊天 JSON，再把文件或文件夹交给网页；网页在浏览器本地完成解析、统计和年度报告生成，不上传聊天内容。

## 非目标

- 不读取微信原生加密数据库。
- 不逆向或复用 WeFlow-Lite 的解密内核、品牌和素材。
- 首版不解析 XLSX。
- 不做好友详情、全文搜索、云同步或账号登录。
- 不持久化聊天内容；刷新页面即清空。

## 用户流程

1. 用户按页面说明，在 WeFlow-Lite 中选择聊天并导出“JSON 数据”。
2. 用户选择整个导出文件夹，或选择多个 `.json` 文件。
3. 页面在 Web Worker 中解析文件，展示识别到的账号、年份和导入警告。
4. 用户选择账号和年份，点击生成报告。
5. 页面展示年度总览、发送/接收、活跃天数、好友数、热力图、消息类型、Top 好友和年度关键词。
6. 用户下载 1080 × 1440 PNG 海报。

## 数据契约

实际 WeFlow JSON 的结构以根对象为主：

```ts
type WeFlowFile = {
  account_id: string
  conversation: {
    id: string
    display_name: string
    kind?: string | number
    last_activity_unix_ms?: number
  }
  messages: Array<{
    id?: string
    conversation_id?: string
    sent_at_unix_ms?: number | string
    direction?: number | string
    sender_id?: string
    sender_name?: string
    category?: string
    kind?: string
    text?: string
    display_text?: string
    local_id?: string
  }>
  version?: string | number
}
```

解析器优先使用实测字段，同时容忍字段缺失。时间小于 10^12 时按秒处理并乘以 1000。未知字段忽略，不因单条坏消息中止整份报告。

会话类型根据 `conversation.id` 判断：

- 以 `@chatroom` 结尾：群聊。
- 以 `gh_` 开头：公众号。
- `filehelper`：系统会话。
- 其他：好友私聊。

## 统计口径

- 年份按浏览器本地时区计算。
- 总消息数：所选账号、年份内全部消息。
- 发出：`direction === 2`；接收：`direction === 1`；其他计入未知。
- 活跃天数：有消息的唯一自然日数量。
- 好友数：有消息的好友私聊会话数量。
- 热力图：星期 × 小时矩阵，以周一为一周起点。
- 消息类型：优先 `category`，其次 `kind`，都缺失时为“文本”。
- Top 好友：只统计好友私聊，按该会话消息总数排序，展示发送和接收数量。
- 年度关键词：只使用可读文本，过滤占位消息、XML、URL、数字、标点和停用词；优先使用 `Intl.Segmenter` 分词，环境不支持时使用中文连续片段。
- 相同消息 ID 在同一账号和会话内去重。

## 隐私与安全

- 文件只在浏览器内存和 Web Worker 中处理。
- 不使用任何上传接口、分析埋点或第三方字体。
- 不把聊天内容写入 Local Storage、IndexedDB 或 URL。
- 对文件内容只做 JSON 解析和统计，不执行聊天文本。
- UI 明确提示：请勿上传至非本人可控的镜像站点。

## 架构

- Vite + React + TypeScript。
- 主线程负责选文件、展示状态和渲染报告。
- Web Worker 读取 `File`、解析 JSON、保存规范化数据并计算报告；大型原始数据不返回主线程。
- `report.ts` 提供纯函数数据管道，便于 Vitest 测试。
- `poster.ts` 使用 Canvas 2D 生成海报，不引入截图库。
- 静态构建输出 `dist`，可直接部署到 Vercel、Cloudflare Pages 或 GitHub Pages。

## 错误处理

- 非 JSON、损坏 JSON、无消息或无法识别结构的文件记为警告，继续处理其他文件。
- 没有可分析数据时显示明确错误。
- 多账号时要求先选择账号。
- 浏览器不支持 Web Worker 或 Canvas 时显示兼容性错误。

## 测试

- 解析实测 schema、秒/毫秒时间、缺失字段和坏文件。
- 统计发送/接收、年份过滤、私聊/群聊分类、活跃天数、热力图、Top 好友和关键词。
- 消息去重。
- `npm test`、`npm run build` 全部通过。
- 使用合成数据验证完整选择文件和生成报告流程，不使用真实聊天内容。

## 部署

- 构建命令：`npm run build`
- 输出目录：`dist`
- Vite 使用相对资源路径，兼容根域名和子路径托管。
