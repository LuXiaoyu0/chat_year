# 微信聊天年度报告 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个在浏览器本地解析 WeFlow JSON 并生成微信年度总结的静态网页。

**Architecture:** React 负责交互和报告展示，Web Worker 负责读取文件、规范化聊天记录与计算年度指标，纯函数模块承载解析和统计逻辑，Canvas 生成分享海报。

**Tech Stack:** Vite, React, TypeScript, Vitest, CSS, Web Worker, Canvas 2D

**Spec:** `docs/superpowers/specs/2026-12-08-chat-yearbook-design.md`

## Global Constraints

- 聊天内容不得上传、持久化或发送给第三方。
- 首版只支持 WeFlow JSON，不支持微信原生数据库和 XLSX。
- 不复制 WeFlow-Lite 的代码、素材、品牌或加密内核。
- 所有测试数据必须是合成数据。
- 构建必须支持静态托管和相对资源路径。
- 保持实现最小化，不增加登录、云同步、全文搜索和好友详情。

---

### Task 1: 项目骨架与数据管道

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `index.html`
- Create: `src/report.ts`
- Create: `src/report.test.ts`

**Interfaces:**
- Produces: `parseWeFlowFile(fileName: string, content: string): ImportedConversation`
- Produces: `buildDataset(files: TextFile[]): Dataset`
- Produces: `analyzeYear(dataset: Dataset, accountId: string, year: number): YearReport`
- Produces: `getOverview(dataset: Dataset): DatasetOverview`

- [ ] **Step 1: Create configuration and dependency manifest**
- [ ] **Step 2: Write failing parser and aggregation tests using synthetic WeFlow JSON**
- [ ] **Step 3: Run `npm test` and confirm tests fail because `src/report.ts` is missing**
- [ ] **Step 4: Implement the smallest parser and aggregation pipeline that passes**
- [ ] **Step 5: Run `npm test` and `npx tsc --noEmit`**
- [ ] **Step 6: Commit Task 1**

### Task 2: Worker and file intake

**Files:**
- Create: `src/report.worker.ts`
- Create: `src/worker-client.ts`
- Create: `src/worker-client.test.ts`
- Modify: `src/report.ts`
- Modify: `src/report.test.ts`

**Interfaces:**
- Consumes: `buildDataset` and `analyzeYear`
- Produces: `parseFiles(files: File[]): Promise<DatasetOverview>`
- Produces: `requestReport(accountId: string, year: number): Promise<YearReport>`

- [ ] **Step 1: Write failing tests for multi-file parsing, warnings and state reset**
- [ ] **Step 2: Run `npm test` and confirm the expected failure**
- [ ] **Step 3: Implement Worker request/response handling and a testable client adapter**
- [ ] **Step 4: Run `npm test` and confirm all data tests pass**
- [ ] **Step 5: Commit Task 2**

### Task 3: React report experience

**Files:**
- Create: `src/main.tsx`
- Create: `src/App.tsx`
- Create: `src/styles.css`
- Create: `public/favicon.svg`
- Modify: `index.html`
- Modify: `tsconfig.json`

**Interfaces:**
- Consumes: `parseFiles` and `requestReport`
- Produces: complete folder/file import, account/year selection and report UI

- [ ] **Step 1: Build the onboarding, loading, error and empty states**
- [ ] **Step 2: Build the summary metrics, heatmap, type chart and friend ranking**
- [ ] **Step 3: Add responsive styles and privacy copy**
- [ ] **Step 4: Run `npm run build` and fix type or bundling errors**
- [ ] **Step 5: Commit Task 3**

### Task 4: PNG poster and deployment documentation

**Files:**
- Create: `src/poster.ts`
- Create: `src/poster.test.ts`
- Modify: `src/App.tsx`
- Create: `README.md`
- Create: `vercel.json`
- Create: `public/_redirects`

**Interfaces:**
- Consumes: `YearReport`
- Produces: `buildPosterModel(report: YearReport, accountLabel: string): PosterModel`
- Produces: `downloadPoster(model: PosterModel): Promise<void>`

- [ ] **Step 1: Write failing tests for poster summary values and text truncation**
- [ ] **Step 2: Run the poster tests and confirm the expected failure**
- [ ] **Step 3: Implement poster model and Canvas renderer**
- [ ] **Step 4: Connect the download button**
- [ ] **Step 5: Document local development and static deployment**
- [ ] **Step 6: Run `npm test`, `npx tsc --noEmit` and `npm run build`**
- [ ] **Step 7: Commit Task 4**

### Task 5: Browser verification

**Files:**
- Create: `tests/fixtures/synthetic-export.json`
- Modify: `README.md`

**Interfaces:**
- Consumes: complete application
- Produces: repeatable manual smoke-test fixture

- [ ] **Step 1: Add synthetic export fixture with two conversations and multiple years**
- [ ] **Step 2: Run the app and verify file selection, year switching and poster download**
- [ ] **Step 3: Verify no network requests occur after page load while processing files**
- [ ] **Step 4: Re-run `npm test`, `npx tsc --noEmit` and `npm run build`**
- [ ] **Step 5: Commit Task 5**
