# 一键部署脚本（Windows 本机 / 局域网演示）
# 用法：
#   .\deploy.ps1                 构建并启动（管理端与接口同端口 3001）
#   .\deploy.ps1 -Seed           构建 + 重建演示数据 + 启动（演示前一天用这个）
#   .\deploy.ps1 -SkipBuild      不重新构建，直接启动（已构建过时用）
#   .\deploy.ps1 -Port 8080      换端口
param(
    [switch]$SkipBuild,
    [switch]$Seed,
    [int]$Port = 3001
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
$root   = $PSScriptRoot
$server = Join-Path $root 'server'
$admin  = Join-Path $root 'admin'

function Step($msg) { Write-Host "`n=== $msg ===" -ForegroundColor Cyan }

# 0. 端口占用检查：提前说清楚，不要抛一屏 Node 堆栈
$busy = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($busy) {
    $pid0 = ($busy | Select-Object -First 1).OwningProcess
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$pid0" -ErrorAction SilentlyContinue
    Write-Host "`n端口 $Port 已被占用，无法启动。" -ForegroundColor Yellow
    Write-Host ("占用进程：PID {0}" -f $pid0)
    if ($proc) { Write-Host ("命令行：{0}" -f $proc.CommandLine) }
    Write-Host "`n两种处理方式："
    Write-Host ("  1) 结束占用进程：taskkill /PID {0} /F" -f $pid0)
    Write-Host "  2) 换端口启动：.\deploy.ps1 -Port 8080 （司机端服务器地址要同步改）"
    exit 1
}

# 1. 依赖
if (-not (Test-Path -LiteralPath (Join-Path $server 'node_modules'))) {
    Step '服务端依赖缺失，执行 npm install'
    Push-Location $server; npm install; Pop-Location
}
if (-not (Test-Path -LiteralPath (Join-Path $admin 'node_modules'))) {
    Step '管理端依赖缺失，执行 npm install'
    Push-Location $admin; npm install; Pop-Location
}

# 2. 构建
if (-not $SkipBuild) {
    Step '构建管理端（vite build -> admin/dist）'
    Push-Location $admin
    npm run build
    Pop-Location

    Step '构建服务端（tsc -> server/dist）'
    Push-Location $server
    npm run build
    Pop-Location
}

# 3. 演示数据
if ($Seed) {
    Step '重建演示数据（node dist/db/seed.js --force）'
    Push-Location $server
    node dist/db/seed.js --force
    Pop-Location
}

# 4. 取真实网卡地址（过滤 WSL / VMware / VirtualBox 等虚拟网卡）
$lanIps = @()
try {
    $lanIps = Get-NetIPConfiguration -ErrorAction SilentlyContinue |
        Where-Object {
            $_.IPv4DefaultGateway -and
            $_.NetAdapter.Status -eq 'Up' -and
            $_.InterfaceAlias -notmatch 'vEthernet|VMware|VirtualBox|Loopback|Bluetooth|Teredo'
        } |
        ForEach-Object { $_.IPv4Address.IPAddress }
} catch { }
if (-not $lanIps) {
    $lanIps = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object {
            $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and
            $_.InterfaceAlias -notmatch 'vEthernet|VMware|VirtualBox|Loopback'
        } |
        Select-Object -ExpandProperty IPAddress
}

Write-Host "`n----------------------------------------------" -ForegroundColor Green
Write-Host "  管理端：http://localhost:$Port/  （账号 admin / admin123）"
foreach ($ip in $lanIps) { Write-Host "  手机端：http://${ip}:$Port/api  （与电脑同一 Wi-Fi）" }
Write-Host "  健康检查：http://localhost:$Port/api/health"
Write-Host "  停止服务：Ctrl + C"
Write-Host "----------------------------------------------" -ForegroundColor Green

# 5. 启动
$env:PORT = $Port
Push-Location $server
try {
    node dist/server.js
} finally {
    Pop-Location
}
