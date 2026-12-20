<#
  Carrom Royal - 1-Click Automated Windows RDP Setup and Management Console
  Pure ASCII encoding for 100% compatibility with Windows PowerShell 5.1 and 7+
  Preserves existing running Cloudflare Tunnel URL on restarts and manager reruns.
#>

$ErrorActionPreference = "Stop"
$AppDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $AppDir
$ToolsDir = Join-Path $AppDir "tools"
$CloudflaredExe = Join-Path $ToolsDir "cloudflared.exe"

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Refresh-Path {
    $machine = [System.Environment]::GetEnvironmentVariable("Path", "Machine")
    $user = [System.Environment]::GetEnvironmentVariable("Path", "User")
    $env:Path = "$machine;$user;$ToolsDir"
}

function Get-SavedTunnelUrl {
    $liveFile = Join-Path $AppDir "LIVE_URL.txt"
    if (Test-Path $liveFile) {
        $u = (Get-Content $liveFile -Raw -ErrorAction SilentlyContinue).Trim()
        if ($u) { return $u }
    }
    $logFile = Join-Path $ToolsDir "tunnel.log"
    if (Test-Path $logFile) {
        $text = Get-Content $logFile -Raw -ErrorAction SilentlyContinue
        if ($text -match "https://[a-zA-Z0-9\-]+\.trycloudflare\.com") {
            return $Matches[0]
        }
    }
    return $null
}

function Is-TunnelRunning {
    $proc = Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue
    if ($proc) { return $true }
    $svc = Get-Service -Name "cloudflared" -ErrorAction SilentlyContinue
    if ($svc -and $svc.Status -eq "Running") { return $true }
    return $false
}

function Ensure-NodeJS {
    Refresh-Path
    if (Get-Command node -ErrorAction SilentlyContinue) {
        Write-Host "[OK] Node.js detected: $(node -v)" -ForegroundColor Green
        return
    }

    Write-Host "[...] Installing Node.js 20 LTS automatically..." -ForegroundColor Yellow
    New-Item -ItemType Directory -Force -Path $ToolsDir | Out-Null
    $msiPath = Join-Path $ToolsDir "node-v20-lts.msi"
    $nodeUrl = "https://nodejs.org/dist/v20.18.0/node-v20.18.0-x64.msi"

    Invoke-WebRequest -Uri $nodeUrl -OutFile $msiPath -UseBasicParsing
    Start-Process msiexec.exe -ArgumentList "/i `"$msiPath`" /qn /norestart" -Wait
    Remove-Item $msiPath -Force -ErrorAction SilentlyContinue

    Refresh-Path
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        $env:Path = "C:\Program Files\nodejs;$env:Path"
    }
    Write-Host "[OK] Node.js installed: $(node -v)" -ForegroundColor Green
}

function Ensure-EnvFile {
    $envPath = Join-Path $AppDir ".env"
    if (Test-Path $envPath) {
        Write-Host "[OK] .env already configured." -ForegroundColor Green
        return
    }

    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $secret = ($bytes | ForEach-Object { $_.ToString("x2") }) -join ""

    $envContent = @"
PORT=3000
NODE_ENV=production
JWT_SECRET=$secret
JWT_EXPIRES_IN=7d
MONGODB_URI=
CORS_ORIGIN=*
"@
    Set-Content -Path $envPath -Value $envContent -Encoding ASCII
    Write-Host "[OK] Generated .env with secure random JWT_SECRET." -ForegroundColor Green
}

function Ensure-AppDependencies {
    Write-Host "[...] Checking production packages..." -ForegroundColor Yellow
    & npm install --omit=dev --no-audit --no-fund
    Write-Host "[OK] App dependencies ready." -ForegroundColor Green
}

function Ensure-PM2AndStart {
    Refresh-Path
    if (-not (Get-Command pm2 -ErrorAction SilentlyContinue)) {
        Write-Host "[...] Installing PM2 process manager (24/7 background runner)..." -ForegroundColor Yellow
        & npm install -g pm2 pm2-windows-startup --no-audit --no-fund
        Refresh-Path
        try { & pm2-startup install | Out-Null } catch {}
    }

    Write-Host "[...] Starting / Restarting Carrom Royal server (capped at 512 MB RAM)..." -ForegroundColor Yellow
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "SilentlyContinue"
    & pm2 describe carrom-royal 2>$null | Out-Null
    $exists = ($LASTEXITCODE -eq 0)
    $ErrorActionPreference = $prevPref

    if ($exists) {
        & pm2 restart carrom-royal --update-env
    } else {
        & pm2 start ecosystem.config.js
    }
    & pm2 save | Out-Null
    Write-Host "[OK] Carrom Royal is LIVE locally at http://localhost:3000" -ForegroundColor Green
}

function Ensure-Cloudflared {
    New-Item -ItemType Directory -Force -Path $ToolsDir | Out-Null
    if (Test-Path $CloudflaredExe) {
        Write-Host "[OK] Cloudflare Tunnel (cloudflared) ready." -ForegroundColor Green
        return
    }
    Write-Host "[...] Downloading official Cloudflare Tunnel binary..." -ForegroundColor Yellow
    $cfUrl = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
    Invoke-WebRequest -Uri $cfUrl -OutFile $CloudflaredExe -UseBasicParsing
    Write-Host "[OK] cloudflared downloaded." -ForegroundColor Green
}

function Start-QuickHttpsTunnel {
    param([switch]$ForceNew)

    Ensure-Cloudflared

    # Preserve existing running tunnel unless ForceNew is explicitly requested
    if ((-not $ForceNew) -and (Is-TunnelRunning)) {
        $existingUrl = Get-SavedTunnelUrl
        Write-Host ""
        Write-Host "==========================================================" -ForegroundColor Cyan
        Write-Host "  TUNNEL ALREADY RUNNING (KEEPING SAME LINK!)" -ForegroundColor Green
        if ($existingUrl) {
            try { Set-Clipboard -Value $existingUrl } catch {}
            Write-Host "  URL: $existingUrl" -ForegroundColor Yellow
            Write-Host "  (Copied to clipboard - no new link was created)" -ForegroundColor Gray
        } else {
            Write-Host "  Permanent or active Cloudflare Tunnel is running." -ForegroundColor Yellow
        }
        Write-Host "==========================================================" -ForegroundColor Cyan
        return
    }

    Write-Host ""
    Write-Host "[...] Starting Free HTTPS + WebSocket Tunnel..." -ForegroundColor Yellow

    if ($ForceNew) {
        Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 500
    }

    $logFile = Join-Path $ToolsDir "tunnel.log"
    if (Test-Path $logFile) { Remove-Item $logFile -Force -ErrorAction SilentlyContinue }

    Start-Process -FilePath $CloudflaredExe `
        -ArgumentList "tunnel --url http://localhost:3000 --logfile `"$logFile`"" `
        -WindowStyle Hidden

    $liveUrl = $null
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Seconds 1
        if (Test-Path $logFile) {
            $text = Get-Content $logFile -Raw -ErrorAction SilentlyContinue
            if ($text -match "https://[a-zA-Z0-9\-]+\.trycloudflare\.com") {
                $liveUrl = $Matches[0]
                break
            }
        }
    }

    if ($liveUrl) {
        Set-Content -Path (Join-Path $AppDir "LIVE_URL.txt") -Value $liveUrl -Encoding ASCII
        try { Set-Clipboard -Value $liveUrl } catch {}
        Write-Host ""
        Write-Host "==========================================================" -ForegroundColor Cyan
        Write-Host "  YOUR GAME IS LIVE (HTTPS + MULTIPLAYER READY)!" -ForegroundColor Green
        Write-Host "  URL: $liveUrl" -ForegroundColor Yellow
        Write-Host "  (Copied to clipboard and saved in LIVE_URL.txt)" -ForegroundColor Gray
        Write-Host "==========================================================" -ForegroundColor Cyan
    } else {
        Write-Host "[!] Tunnel is taking longer than expected. Check tools\tunnel.log" -ForegroundColor Red
    }
}

function Connect-PermanentDomain {
    Ensure-Cloudflared
    Write-Host ""
    Write-Host "How to get your Cloudflare Tunnel Token (takes 1 minute):" -ForegroundColor Cyan
    Write-Host "  1. Log in to dash.cloudflare.com -> Zero Trust -> Networks -> Tunnels"
    Write-Host "  2. Create a Tunnel -> choose Cloudflared -> copy ONLY the long token string"
    Write-Host "  3. Add Public Hostname: yourdomain.com -> HTTP -> localhost:3000"
    Write-Host ""
    $token = Read-Host "Paste your Cloudflare Tunnel Token (or press Enter to cancel)"
    if ([string]::IsNullOrWhiteSpace($token)) { return }

    Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "SilentlyContinue"
    & $CloudflaredExe service uninstall 2>$null | Out-Null
    $ErrorActionPreference = $prevPref
    & $CloudflaredExe service install $token.Trim()
    Start-Service cloudflared -ErrorAction SilentlyContinue
    Write-Host "[OK] Permanent Cloudflare Tunnel installed as a 24/7 Windows Service!" -ForegroundColor Green
}

function Update-MongoUri {
    Ensure-EnvFile
    $envPath = Join-Path $AppDir ".env"
    Write-Host ""
    $uri = Read-Host "Paste MongoDB Atlas URI (leave empty to keep in-memory mode)"
    $lines = Get-Content $envPath | Where-Object { $_ -notmatch "^MONGODB_URI=" }
    $lines += "MONGODB_URI=$($uri.Trim())"
    Set-Content -Path $envPath -Value $lines -Encoding ASCII
    Refresh-Path
    & pm2 restart carrom-royal --update-env
    Write-Host "[OK] Database setting updated and server restarted (same link kept)." -ForegroundColor Green
}

function Restart-GameOnly {
    Refresh-Path
    if (-not (Test-Path (Join-Path $AppDir "node_modules"))) {
        Ensure-AppDependencies
    }
    Ensure-PM2AndStart
    $existingUrl = Get-SavedTunnelUrl
    if ($existingUrl -and (Is-TunnelRunning)) {
        Write-Host "[OK] Server restarted! Your existing link is unchanged: $existingUrl" -ForegroundColor Green
    } else {
        Write-Host "[OK] Server restarted on http://localhost:3000." -ForegroundColor Green
    }
}

function Run-FullAutoSetup {
    Write-Host ""
    Write-Host "=== STARTING 1-CLICK FULL AUTOMATED DEPLOYMENT ===" -ForegroundColor Cyan
    Ensure-NodeJS
    Ensure-EnvFile
    Ensure-AppDependencies
    Ensure-PM2AndStart
    Start-QuickHttpsTunnel
    Write-Host ""
    Write-Host "[DONE] Everything is installed, running 24/7, and live online!" -ForegroundColor Green
}

while ($true) {
    Clear-Host
    Write-Host "==========================================================" -ForegroundColor Cyan
    Write-Host "     CARROM ROYAL - 1-CLICK VPS DEPLOY AND MANAGER" -ForegroundColor Yellow
    Write-Host "==========================================================" -ForegroundColor Cyan
    $currentUrl = Get-SavedTunnelUrl
    $tunnelUp = Is-TunnelRunning
    if ($currentUrl) {
        $statusTag = if ($tunnelUp) { "LIVE" } else { "STOPPED" }
        Write-Host "  Current URL [$statusTag]: $currentUrl" -ForegroundColor Green
        Write-Host "----------------------------------------------------------" -ForegroundColor DarkGray
    }
    Write-Host "  [1] FULL 1-CLICK AUTO-SETUP (Keeps existing link if running)"
    Write-Host "  [2] Show / Start Free HTTPS Link (Never replaces active link)"
    Write-Host "  [3] Connect Permanent Custom Domain (Never changes even on reboot)"
    Write-Host "  [4] Connect / Update MongoDB Atlas URI"
    Write-Host "  [5] Check Server Status and RAM Usage"
    Write-Host "  [6] Restart Carrom Server (Keeps exact same link)"
    Write-Host "  [7] Stop Server and Tunnel"
    Write-Host "  [8] Force Generate Brand-New Temp Link"
    Write-Host "  [0] Exit"
    Write-Host "==========================================================" -ForegroundColor Cyan
    $choice = Read-Host "Choose an option (1-8 or 0)"

    try {
        switch ($choice) {
            "1" { Run-FullAutoSetup }
            "2" { Start-QuickHttpsTunnel }
            "3" { Connect-PermanentDomain }
            "4" { Update-MongoUri }
            "5" { Refresh-Path; & pm2 status; & pm2 logs carrom-royal --lines 15 --nostream }
            "6" { Restart-GameOnly }
            "7" {
                Refresh-Path
                $prevPref = $ErrorActionPreference
                $ErrorActionPreference = "SilentlyContinue"
                & pm2 stop carrom-royal 2>$null | Out-Null
                $ErrorActionPreference = $prevPref
                Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
                Write-Host "[OK] Server and tunnel stopped." -ForegroundColor Yellow
            }
            "8" { Start-QuickHttpsTunnel -ForceNew }
            "0" { exit 0 }
            default { Write-Host "Invalid option." -ForegroundColor Red }
        }
    } catch {
        Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    }

    Write-Host ""
    Read-Host "Press Enter to return to menu"
}
