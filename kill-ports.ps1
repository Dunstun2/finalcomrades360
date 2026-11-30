# Kill all Node.js processes and free up ports
# Run with: powershell -ExecutionPolicy Bypass -File kill-ports.ps1

Write-Host "🔍 Finding Node.js processes..." -ForegroundColor Yellow

$nodeProcesses = Get-Process -Name "node" -ErrorAction SilentlyContinue

if ($nodeProcesses) {
    Write-Host "⚠️  Found $($nodeProcesses.Count) Node.js process(es)" -ForegroundColor Yellow
    
    foreach ($process in $nodeProcesses) {
        Write-Host "   Killing PID: $($process.Id)" -ForegroundColor Gray
    }
    
    Stop-Process -Name "node" -Force -ErrorAction SilentlyContinue
    Write-Host "✅ All Node.js processes killed" -ForegroundColor Green
} else {
    Write-Host "✅ No Node.js processes running" -ForegroundColor Green
}

Write-Host ""
Write-Host "⏳ Waiting for ports to be released..." -ForegroundColor Yellow
Start-Sleep -Seconds 3

Write-Host ""
Write-Host "🔍 Checking port usage..." -ForegroundColor Yellow

$ports = @(4500, 5005, 6001)
$allClear = $true

foreach ($port in $ports) {
    $connections = netstat -ano | Select-String ":$port " | Where-Object { $_ -notmatch "TIME_WAIT" }
    
    if ($connections) {
        Write-Host "   Port $port is still in use" -ForegroundColor Red
        $allClear = $false
    } else {
        Write-Host "   Port $port is free ✓" -ForegroundColor Green
    }
}

Write-Host ""

if ($allClear) {
    Write-Host "🎉 All ports are free! You can now run: npm run dev" -ForegroundColor Green
} else {
    Write-Host "⚠️  Some ports are still in use. Wait 10 seconds and try again." -ForegroundColor Yellow
}

Write-Host ""
