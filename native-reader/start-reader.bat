@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo.
echo ========================================
echo   聊天年度报告 - 本地读取器
echo ========================================
echo.
echo 请先登录微信，并保持微信窗口运行。
echo 程序只读取本机数据库，不会上传聊天内容。
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 没有找到 Node.js，请安装 Node.js 24 或更高版本。
  echo https://nodejs.org/
  pause
  exit /b 1
)

node -e "const v=process.versions.node.split('.').map(Number);process.exit(v[0]>=24?0:1)"
if errorlevel 1 (
  echo [错误] Node.js 版本太低，需要 24 或更高版本。
  node --version
  pause
  exit /b 1
)

set "ANONYMIZE="
set /p HIDE_FRIENDS=是否隐藏好友昵称？输入 Y 隐藏，直接回车保留：
if /i "%HIDE_FRIENDS%"=="Y" set "ANONYMIZE=--anonymize"

echo.
echo 正在读取本机微信数据库，请稍候……
node reader.mjs --output "%~dp0native-report.json" %ANONYMIZE%
if errorlevel 1 (
  echo.
  echo [失败] 没有生成报告。请查看上面的错误信息。
  pause
  exit /b 1
)

echo.
echo [完成] 已生成：
echo %~dp0native-report.json
echo.
echo 回到网页，点击“选择统计报告”导入这个文件。
start "" explorer.exe /select,"%~dp0native-report.json"
pause
