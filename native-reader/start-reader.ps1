param(
    [switch]$PrepareOnly,
    [string]$RuntimeRoot = ""
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$NodeVersion = "24.19.0"
$PythonVersion = "3.11.9"
$NodeSha256 = "57f71ab3652e797d84acddc79c81cc9ff1c6ddb2a1974cdb83f00fee9bff4c73"
$PythonSha256 = "009d6bf7e3b2ddca3d784fa09f90fe54336d5b60f0e0f305c37f400bf83cfd3b"
$Root = $PSScriptRoot

if (-not $RuntimeRoot) {
    $RuntimeRoot = $env:CHAT_YEARBOOK_RUNTIME_ROOT
}
if (-not $RuntimeRoot) {
    $RuntimeRoot = Join-Path $env:LOCALAPPDATA "ChatYearbook\runtime"
}
$RuntimeRoot = [IO.Path]::GetFullPath($RuntimeRoot)

function Show-ErrorAndExit([string]$Message) {
    Write-Host ""
    Write-Host "[失败] $Message" -ForegroundColor Red
    exit 1
}

function Get-VerifiedArchive {
    param(
        [string[]]$Urls,
        [string]$ZipPath,
        [string]$ExpectedSha256
    )

    $lastError = $null
    foreach ($uri in $Urls) {
        try {
            Write-Host "首次运行，正在下载便携运行时：$uri"
            if (Test-Path -LiteralPath $ZipPath) {
                Remove-Item -LiteralPath $ZipPath -Force
            }
            Invoke-WebRequest -UseBasicParsing -Uri $uri -OutFile $ZipPath -TimeoutSec 180
            $actual = (Get-FileHash -LiteralPath $ZipPath -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($actual -ne $ExpectedSha256.ToLowerInvariant()) {
                throw "SHA-256 校验失败"
            }
            Unblock-File -LiteralPath $ZipPath -ErrorAction SilentlyContinue
            return
        } catch {
            $lastError = $_
            if (Test-Path -LiteralPath $ZipPath) {
                Remove-Item -LiteralPath $ZipPath -Force -ErrorAction SilentlyContinue
            }
            Write-Host "下载源不可用，尝试下一个地址……" -ForegroundColor Yellow
        }
    }
    throw "便携运行时下载失败：$($lastError.Exception.Message)"
}

function Ensure-PortableRuntimes {
    New-Item -ItemType Directory -Force -Path $RuntimeRoot | Out-Null

    $localNode = Join-Path $Root "runtime\node.exe"
    if (Test-Path -LiteralPath $localNode) {
        $nodeExe = $localNode
    } else {
        $nodeDir = Join-Path $RuntimeRoot "node-v$NodeVersion-win-x64"
        $nodeExe = Join-Path $nodeDir "node.exe"
        if (-not (Test-Path -LiteralPath $nodeExe)) {
            $nodeZip = Join-Path $RuntimeRoot "node-v$NodeVersion-win-x64.zip"
            Get-VerifiedArchive -Urls @(
                "https://nodejs.org/dist/v$NodeVersion/node-v$NodeVersion-win-x64.zip",
                "https://npmmirror.com/mirrors/node/v$NodeVersion/node-v$NodeVersion-win-x64.zip"
            ) -ZipPath $nodeZip -ExpectedSha256 $NodeSha256
            Expand-Archive -LiteralPath $nodeZip -DestinationPath $RuntimeRoot -Force
            Remove-Item -LiteralPath $nodeZip -Force
            if (-not (Test-Path -LiteralPath $nodeExe)) {
                throw "Node.js 便携包解压后缺少 node.exe"
            }
        }
    }

    $localPython = Join-Path $Root "runtime\python.exe"
    if (Test-Path -LiteralPath $localPython) {
        $pythonExe = $localPython
    } else {
        $pythonDir = Join-Path $RuntimeRoot "python-$PythonVersion-embed-amd64"
        $pythonExe = Join-Path $pythonDir "python.exe"
        if (-not (Test-Path -LiteralPath $pythonExe)) {
            $pythonZip = Join-Path $RuntimeRoot "python-$PythonVersion-embed-amd64.zip"
            Get-VerifiedArchive -Urls @(
                "https://www.python.org/ftp/python/$PythonVersion/python-$PythonVersion-embed-amd64.zip",
                "https://registry.npmmirror.com/-/binary/python/$PythonVersion/python-$PythonVersion-embed-amd64.zip"
            ) -ZipPath $pythonZip -ExpectedSha256 $PythonSha256
            New-Item -ItemType Directory -Force -Path $pythonDir | Out-Null
            Expand-Archive -LiteralPath $pythonZip -DestinationPath $pythonDir -Force
            Remove-Item -LiteralPath $pythonZip -Force
            if (-not (Test-Path -LiteralPath $pythonExe)) {
                throw "Python 便携包解压后缺少 python.exe"
            }
        }
    }

    $nodeVersion = & $nodeExe --version
    if ($LASTEXITCODE -ne 0) {
        throw "Node.js 便携运行时无法启动"
    }
    & $pythonExe -c "import ctypes, hashlib, hmac, json" | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw "Python 便携运行时无法启动"
    }
    Write-Host "便携运行时已就绪：Node.js $nodeVersion / Python $PythonVersion"

    return @{
        Node = $nodeExe
        Python = $pythonExe
    }
}

try {
    Write-Host ""
    Write-Host "========================================"
    Write-Host "  聊天年度报告 - 本地读取器"
    Write-Host "========================================"
    Write-Host ""
    Write-Host "首次运行会自动准备便携运行时，不安装 Node.js 或 Python。"
    Write-Host "程序只读取本机微信数据库，不会上传聊天内容。"
    Write-Host ""

    $runtimes = Ensure-PortableRuntimes
    if ($PrepareOnly) {
        Write-Host "运行时准备完成。"
        exit 0
    }

    $wechat = Get-Process -Name "Weixin", "WeChat" -ErrorAction SilentlyContinue
    if (-not $wechat) {
        Write-Host "[提示] 没有检测到正在运行的微信，请确认微信已登录并保持运行。" -ForegroundColor Yellow
    }

    $output = Join-Path $Root "native-report.json"
    $readerArgs = @((Join-Path $Root "reader.mjs"), "--output", $output)
    $hideInput = Read-Host "是否隐藏好友昵称？输入 Y 隐藏，直接回车保留"
    if ($hideInput -match "^[Yy]") {
        $readerArgs += "--anonymize"
    }

    $env:PYTHON = $runtimes.Python
    $env:PYTHONUTF8 = "1"
    $env:PYTHONIOENCODING = "utf-8"

    Write-Host ""
    Write-Host "正在读取本机微信数据库，请稍候……"
    & $runtimes.Node @readerArgs
    if ($LASTEXITCODE -ne 0) {
        throw "没有生成报告，请查看上面的错误信息。"
    }
    if (-not (Test-Path -LiteralPath $output)) {
        throw "读取器没有生成 native-report.json。"
    }

    Write-Host ""
    Write-Host "[完成] 已生成：" -ForegroundColor Green
    Write-Host $output
    Write-Host "回到网页，点击“选择统计报告”导入这个文件。"
    Start-Process -FilePath "explorer.exe" -ArgumentList "/select,`"$output`""
} catch {
    Show-ErrorAndExit $_.Exception.Message
}
