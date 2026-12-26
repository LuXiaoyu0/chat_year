# 手动上传 GitHub 并启用公网访问

这个仓库已经包含了 GitHub Pages 自动部署工作流：

```text
.github/workflows/deploy-pages.yml
```

你只需要把文件上传到 GitHub，不需要在本地运行 `npm install` 或 `npm run build`，GitHub Actions 会自动执行测试、构建并发布。

## 一、创建仓库

1. 登录 GitHub。
2. 点击右上角 `+` → `New repository`。
3. 仓库名可以填：`chat-yearbook`。
4. 选择 `Public`。
5. **不要**勾选自动创建 README、`.gitignore` 或 License，避免和上传文件冲突。
6. 创建仓库。

## 二、上传文件

1. 解压 `chat-yearbook-github-upload.zip`。
2. 打开解压后的文件夹，确保能看到：

```text
package.json
package-lock.json
README.md
src/
public/
native-reader/
.github/
```

3. 在 GitHub 新建的仓库页面点击 `uploading an existing file`。
4. 进入解压后的文件夹，选中里面**所有文件和文件夹**，拖到 GitHub 上传区域。
5. 确认根目录能看到 `package.json`，不是 `chat-yearbook/package.json`。
6. 填写提交信息，例如：

```text
feat: add chat yearbook
```

7. 点击 `Commit changes`。

## 三、开启 GitHub Pages

上传完成后：

1. 打开仓库的 `Settings`。
2. 左侧进入 `Pages`。
3. 在 `Build and deployment` 中把 `Source` 设为 `GitHub Actions`。
4. 回到仓库的 `Actions` 页面。

首次推送后可能已经自动出现 `Deploy Chat Yearbook`：

- 如果正在运行，等待完成。
- 如果失败，先确认 Pages 的 Source 已设为 `GitHub Actions`，再点击 `Re-run jobs`。
- 如果没有出现，手动运行 `Deploy Chat Yearbook`。

## 四、获得公网地址

工作流成功后，页面通常是：

```text
https://你的 GitHub 用户名.github.io/chat-yearbook/
```

Actions 的 `deploy` 步骤里也会显示实际的 `page_url`。

## 五、验证

打开公网地址后，确认：

- 首页能正常显示；
- `下载 Windows 本地读取器` 按钮可以下载压缩包；
- 导入本地读取器生成的 `native-report.json` 后可以生成报告；
- 点击 `下载分享海报` 可以生成 PNG；
- 点击 `复制分享链接` 后可以在新标签页打开分享报告。

## 六、不要上传的内容

以下内容不要手动上传到 GitHub：

```text
node_modules/
dist/
.git/
native-report.json
*.db
*.db-wal
*.db-shm
keys-*.json
master.key
```

仓库里的 `.gitignore` 已经忽略了这些路径，手动上传时也要确认没有带入。

## 七、可选的 Vercel 部署

如果不使用 GitHub Pages，也可以在 Vercel 中导入同一个 GitHub 仓库：

- Framework Preset：`Vite`
- Build Command：`npm run build`
- Output Directory：`dist`

仓库根目录的 `vercel.json` 已经配置了静态部署和安全响应头。
