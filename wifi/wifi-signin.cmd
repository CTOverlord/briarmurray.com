@echo off
setlocal EnableExtensions
title Wi-Fi sign-in set-up
rem Wi-Fi sign-in set-up (projects/wifi-signin/README.md in the brain). Run it once on Isla's or Briar's laptop.
rem It copies the script after the last line of this file to C:\Program Files\WiFi Sign-in, saves the lock's settings
rem from this laptop's own Wi-Fi, adds four Windows tasks and a "Wi-Fi sign-in" icon on every login's desktop.
rem It never changes the lock's rules, NextDNS, the learning apps or anyone's files. The remover takes it off.
rem   /check   read only, for Claude: copies the script to a temporary folder and shows what it would save.
set "SELF=%~f0"
set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if /i "%~1"=="/check" goto check
set "ISADMIN="
"%SystemRoot%\System32\fltmc.exe" >nul 2>&1
if not errorlevel 1 set "ISADMIN=1"
"%SystemRoot%\System32\whoami.exe" /groups 2>nul | "%SystemRoot%\System32\find.exe" "S-1-16-12288" >nul 2>&1
if not errorlevel 1 set "ISADMIN=1"
"%SystemRoot%\System32\whoami.exe" /groups 2>nul | "%SystemRoot%\System32\find.exe" "S-1-16-16384" >nul 2>&1
if not errorlevel 1 set "ISADMIN=1"
if not defined ISADMIN goto elevate
set "DEST=%ProgramFiles%\WiFi Sign-in"
if not exist "%DEST%" mkdir "%DEST%"
if not exist "%DEST%" goto fail
"%PS%" -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText($env:SELF); $i=$s.LastIndexOf('#==WIFI-SIGNIN'+'-SCRIPT=='); if ($i -lt 0) { exit 1 }; [IO.File]::WriteAllText($env:DEST+'\WiFiSignIn.ps1', $s.Substring($i))"
if errorlevel 1 goto fail
"%PS%" -NoProfile -ExecutionPolicy Bypass -File "%DEST%\WiFiSignIn.ps1" -Install
echo.
echo   Press any key to close this window.
pause >nul
exit /b 0

:elevate
if /i "%~1"=="/elevated" goto stuck
echo.
echo   Wi-Fi sign-in set-up
echo   --------------------
echo   Windows will now ask for the Dad password. The set-up carries on
echo   in a new window once it is given.
"%PS%" -NoProfile -ExecutionPolicy Bypass -Command "try { Unblock-File -LiteralPath $env:SELF } catch {}; try { Start-Process -FilePath $env:SELF -ArgumentList '/elevated' -Verb RunAs -ErrorAction Stop } catch { exit 1 }"
if errorlevel 1 goto noadmin
exit /b 0

:noadmin
echo.
echo   Nothing was changed: Windows did not get the Dad password.
echo   Open the file again to try again.
echo.
echo   Press any key to close this window.
pause >nul
exit /b 1

:check
set "TMPD=%TEMP%\WiFiSignIn-check"
if not exist "%TMPD%" mkdir "%TMPD%"
"%PS%" -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText($env:SELF); $i=$s.LastIndexOf('#==WIFI-SIGNIN'+'-SCRIPT=='); if ($i -lt 0) { exit 1 }; [IO.File]::WriteAllText($env:TMPD+'\WiFiSignIn.ps1', $s.Substring($i))"
if errorlevel 1 exit /b 1
"%PS%" -NoProfile -ExecutionPolicy Bypass -File "%TMPD%\WiFiSignIn.ps1" -Inspect
exit /b %errorlevel%

:fail
echo.
echo   Something went wrong copying the files, so nothing else was changed.
echo   Take a photo of this window for Claude.
echo.
echo   Press any key to close this window.
pause >nul
exit /b 1

:stuck
echo.
echo   Windows opened this again without administrator rights, so nothing was changed
echo   and it has stopped here instead of trying again.
echo.
echo   Sign in to the laptop as Dad and open the file from there.
echo   If this shows in the Dad login too, take a photo of this window for Claude:
echo.
echo   Login: %USERNAME%
"%SystemRoot%\System32\whoami.exe" /groups | "%SystemRoot%\System32\find.exe" "Mandatory Label"
"%SystemRoot%\System32\reg.exe" query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System" /v EnableLUA 2>nul | "%SystemRoot%\System32\find.exe" "EnableLUA"
"%SystemRoot%\System32\reg.exe" query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System" /v ConsentPromptBehaviorUser 2>nul | "%SystemRoot%\System32\find.exe" "Consent"
echo.
echo   Press any key to close this window.
pause >nul
exit /b 1


rem The script below is copied out by the lines above; Windows never runs it from here.
#==WIFI-SIGNIN-SCRIPT==
# Wi-Fi sign-in for Isla's and Briar's laptops (projects/wifi-signin/README.md in the brain).
# Their Wi-Fi only looks names up through NextDNS, encrypted, with no fallback: that is the lock. It also means the
# laptop can never reach the sign-in page of an airport lounge, hotel or cafe. This steps the Wi-Fi off the lock's
# settings while the page is signed, then puts them back by itself and checks with NextDNS that the lock works.
# It never changes the lock's rules, NextDNS, the learning apps or anyone's files.
#
#   (no switch)  the desktop icon. Runs as whoever is signed in, asks Windows for the Dad password, opens the
#                sign-in page in a separate browser window and shows how it went.
#   -Open        (administrator) steps the Wi-Fi off the lock's settings and starts the watch task.
#   -Auto        (task, runs as SYSTEM when the Wi-Fi connects) if the internet does not work within 30 seconds,
#                does what -Open does with no password, opens the sign-in page and waits like -Watch.
#   -Page        (task, runs as whoever is signed in) opens the sign-in page and shows how it went.
#   -Watch       (task, runs as SYSTEM) waits for the internet, then puts the lock back and checks it.
#   -Boot        (task, at start-up) puts the lock back if the laptop restarted in the middle.
#   -Lock        (administrator) puts the lock back now.
#   -Install     (administrator) saves this laptop's lock settings, adds the two tasks and the desktop icon.
#   -Uninstall   (administrator) puts the lock back if needed and removes the tasks and the icon.
#   -Inspect     read only: shows what -Install would save and what NextDNS says now. Changes nothing.
#   -Preview     read only: prints every message the icon can end with. Changes nothing.
param([switch]$Open, [switch]$Watch, [switch]$Boot, [switch]$Lock, [switch]$Install, [switch]$Uninstall,
      [switch]$Inspect, [switch]$Preview, [switch]$Auto, [switch]$Page)

$ErrorActionPreference = 'Stop'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

$Version     = '2.0 (27 December 2026)'
$Dir         = $PSScriptRoot
$Self        = Join-Path $Dir 'WiFiSignIn.ps1'
$SavedFile   = Join-Path $Dir 'lock-settings.json'
$StateFile   = Join-Path $Dir 'state.json'
$LogFile     = Join-Path $Dir 'log.txt'
$TaskWatch   = 'Wi-Fi sign-in - lock back on'
$TaskBoot    = 'Wi-Fi sign-in - restart check'
$TaskAuto    = 'Wi-Fi sign-in - new Wi-Fi check'
$TaskPage    = 'Wi-Fi sign-in - sign-in page'
$AutoFile    = Join-Path $Dir 'auto.json'
$AutoWait    = 30     # a newly joined Wi-Fi gets this long to work under the lock before the lock steps aside by itself
$AutoPerHour = 3      # the lock steps aside by itself at most this many times an hour
$OpenSeconds = 20     # the browsers' secure lookup setting is relaxed this long, and the lock stays off at least this long
$MaxSeconds  = 600    # the lock goes back on after 10 minutes whatever happens
$PsExe       = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$DnsRoot     = 'SYSTEM\CurrentControlSet\Services\Dnscache\InterfaceSpecificParameters'
$Browsers    = [ordered]@{ Chrome = 'HKLM:\SOFTWARE\Policies\Google\Chrome'; Edge = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge' }

# ---------------------------------------------------------------------------------------------- small helpers

function Get-Now { [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() }

function Write-Log([string]$m) {
    try {
        Add-Content -LiteralPath $LogFile -Value ((Get-Date).ToString('yyyy-MM-dd HH:mm:ss') + '  ' + $m) -Encoding UTF8
        $lines = @(Get-Content -LiteralPath $LogFile -Encoding UTF8)
        if ($lines.Count -gt 400) { Set-Content -LiteralPath $LogFile -Value ($lines | Select-Object -Last 300) -Encoding UTF8 }
    } catch {}
}

function Read-Json([string]$path) {
    if (-not (Test-Path -LiteralPath $path)) { return $null }
    for ($i = 0; $i -lt 6; $i++) {
        try { return (Get-Content -LiteralPath $path -Raw -Encoding UTF8 | ConvertFrom-Json) } catch { Start-Sleep -Milliseconds 300 }
    }
    return $null
}

function Write-Json([string]$path, $obj) {
    $tmp = $path + '.tmp'
    Set-Content -LiteralPath $tmp -Value (ConvertTo-Json -InputObject $obj -Depth 8) -Encoding UTF8
    Move-Item -LiteralPath $tmp -Destination $path -Force
}

function Write-State([hashtable]$s) { Write-Json $StateFile $s }

function Test-Admin {
    $p = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
    return $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Split-List([string]$s) {
    if (-not $s) { return @() }
    return @($s -split '[,\s]+' | Where-Object { $_ })
}

function Say([string]$t = '') { Write-Host ('  ' + $t) }

function Wait-Key {
    Say
    Say 'Press any key to close this window.'
    try { [void]$Host.UI.RawUI.ReadKey('NoEcho,IncludeKeyDown') } catch { Start-Sleep -Seconds 30 }
}

# ---------------------------------------------------------------------------------------------- the Wi-Fi settings

function Get-WifiAdapters {
    return @(Get-NetAdapter -Physical -ErrorAction SilentlyContinue |
             Where-Object { $_.NdisPhysicalMedium -eq 9 -or $_.InterfaceType -eq 71 })
}

function Find-Adapter([string]$guid) {
    return (Get-NetAdapter -IncludeHidden -ErrorAction SilentlyContinue |
            Where-Object { $_.InterfaceGuid -eq $guid } | Select-Object -First 1)
}

# The servers typed in by hand (Settings > Wi-Fi > Hardware properties > DNS server assignment > Manual).
# Empty when the Wi-Fi is on Automatic.
function Get-StaticDns([string]$guid) {
    $v4 = ''; $v6 = ''
    try { $v4 = [string](Get-ItemProperty -LiteralPath "HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces\$guid" -Name NameServer -ErrorAction Stop).NameServer } catch {}
    try { $v6 = [string](Get-ItemProperty -LiteralPath "HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip6\Parameters\Interfaces\$guid" -Name NameServer -ErrorAction Stop).NameServer } catch {}
    return [pscustomobject]@{ v4 = @(Split-List $v4); v6 = @(Split-List $v6) }
}

# Windows keeps each server's encrypted lookup settings (template, no fallback) under Dnscache. The names of the keys
# differ between Windows versions, so the whole branch for the Wi-Fi is saved and put back as it was.
function Export-DohBranch([string]$guid) {
    $items = New-Object System.Collections.ArrayList
    $root = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey("$DnsRoot\$guid")
    if ($null -eq $root) { return }
    $walk = New-Object System.Collections.Queue
    $walk.Enqueue(@($root, ''))
    while ($walk.Count -gt 0) {
        $pair = $walk.Dequeue(); $k = $pair[0]; $rel = $pair[1]
        $names = @($k.GetValueNames())
        if ($names.Count -eq 0) { [void]$items.Add([pscustomobject]@{ key = $rel; name = $null; kind = ''; value = $null }) }
        foreach ($n in $names) {
            $kind = $k.GetValueKind($n).ToString()
            $val = $k.GetValue($n, $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
            if ($kind -eq 'Binary') { $val = [Convert]::ToBase64String([byte[]]$val) }
            if ($kind -eq 'MultiString') { $val = @($val) }
            [void]$items.Add([pscustomobject]@{ key = $rel; name = $n; kind = $kind; value = $val })
        }
        foreach ($sub in $k.GetSubKeyNames()) {
            $child = $k.OpenSubKey($sub)
            if ($null -ne $child) { $walk.Enqueue(@($child, $(if ($rel) { "$rel\$sub" } else { $sub }))) }
        }
        $k.Close()
    }
    return $items   # unrolls into the pipeline: callers wrap it in @()
}

function Import-DohBranch([string]$guid, $items) {
    foreach ($it in @($items)) {
        $path = "$DnsRoot\$guid"
        if ($it.key) { $path = "$path\$($it.key)" }
        $k = [Microsoft.Win32.Registry]::LocalMachine.CreateSubKey($path)
        try {
            if ($null -ne $it.name) {
                switch ([string]$it.kind) {
                    'QWord'        { $k.SetValue($it.name, [long]$it.value, [Microsoft.Win32.RegistryValueKind]::QWord) }
                    'DWord'        { $k.SetValue($it.name, [int]$it.value, [Microsoft.Win32.RegistryValueKind]::DWord) }
                    'ExpandString' { $k.SetValue($it.name, [string]$it.value, [Microsoft.Win32.RegistryValueKind]::ExpandString) }
                    'MultiString'  { $k.SetValue($it.name, [string[]]@($it.value), [Microsoft.Win32.RegistryValueKind]::MultiString) }
                    'Binary'       { $k.SetValue($it.name, [Convert]::FromBase64String([string]$it.value), [Microsoft.Win32.RegistryValueKind]::Binary) }
                    default        { $k.SetValue($it.name, [string]$it.value, [Microsoft.Win32.RegistryValueKind]::String) }
                }
            }
        } finally { $k.Close() }
    }
}

# Each server's template, from the saved branch (a value named DohTemplate under a key named after the server),
# or else from Windows' own table of encrypted servers.
function Get-Templates($adapters) {
    $out = New-Object System.Collections.ArrayList
    $seen = @{}
    foreach ($a in @($adapters)) {
        foreach ($it in @($a.doh)) {
            if ($it.name -eq 'DohTemplate' -and $it.value -and $it.key) {
                $ip = ($it.key -split '\\')[-1]
                if (-not $seen.ContainsKey($ip)) { $seen[$ip] = 1; [void]$out.Add([pscustomobject]@{ ip = $ip; template = [string]$it.value }) }
            }
        }
        foreach ($ip in (@($a.v4) + @($a.v6))) {
            if ($seen.ContainsKey($ip)) { continue }
            try {
                $e = Get-DnsClientDohServerAddress -ServerAddress $ip -ErrorAction Stop
                if ($e -and $e.DohTemplate) { $seen[$ip] = 1; [void]$out.Add([pscustomobject]@{ ip = $ip; template = [string]$e.DohTemplate }) }
            } catch {}
        }
    }
    return $out   # unrolls into the pipeline: callers wrap it in @()
}

function Get-ProfileId($templates) {
    foreach ($t in @($templates)) { if ($t.template -match 'dns\.nextdns\.io/([A-Za-z0-9]+)') { return $Matches[1] } }
    foreach ($b in $Browsers.Keys) {
        try {
            $v = [string](Get-ItemProperty -LiteralPath $Browsers[$b] -Name DnsOverHttpsTemplates -ErrorAction Stop).DnsOverHttpsTemplates
            if ($v -match 'dns\.nextdns\.io/([A-Za-z0-9]+)') { return $Matches[1] }
        } catch {}
    }
    return ''
}

function Get-BrowserMode([string]$b) {
    try { return [string](Get-ItemProperty -LiteralPath $Browsers[$b] -Name DnsOverHttpsMode -ErrorAction Stop).DnsOverHttpsMode } catch { return '' }
}

function Set-BrowserMode([string]$b, [string]$v) {
    Set-ItemProperty -LiteralPath $Browsers[$b] -Name DnsOverHttpsMode -Value $v -Type String
}

# What the lock looks like on this laptop right now.
function Get-LockNow {
    $adapters = New-Object System.Collections.ArrayList
    foreach ($a in Get-WifiAdapters) {
        $g = [string]$a.InterfaceGuid
        $d = Get-StaticDns $g
        if ($d.v4.Count -eq 0 -and $d.v6.Count -eq 0) { continue }
        [void]$adapters.Add([pscustomobject]@{ guid = $g; name = [string]$a.Name; v4 = @($d.v4); v6 = @($d.v6); doh = @(Export-DohBranch $g) })
    }
    $templates = @(Get-Templates $adapters)
    $modes = [ordered]@{}
    foreach ($b in $Browsers.Keys) { $modes[$b] = Get-BrowserMode $b }
    return [pscustomobject]@{
        version = 1; savedAt = (Get-Now); adapters = @($adapters); templates = @($templates)
        profile = (Get-ProfileId $templates); browsers = [pscustomobject]$modes
    }
}

# Windows' own table of encrypted servers, as a second way for the lock's servers to stay encrypted with no fallback.
function Set-GlobalDoh($saved) {
    foreach ($t in @($saved.templates)) {
        try {
            $e = $null
            try { $e = Get-DnsClientDohServerAddress -ServerAddress $t.ip -ErrorAction Stop } catch {}
            if ($e) { Set-DnsClientDohServerAddress -ServerAddress $t.ip -DohTemplate $t.template -AllowFallbackToUdp $false -AutoUpgrade $true -ErrorAction Stop | Out-Null }
            else { Add-DnsClientDohServerAddress -ServerAddress $t.ip -DohTemplate $t.template -AllowFallbackToUdp $false -AutoUpgrade $true -ErrorAction Stop | Out-Null }
        } catch { Write-Log ("could not set Windows' encrypted entry for " + $t.ip + ': ' + $_.Exception.Message) }
    }
}

function Set-DnsByNetsh([int]$idx, [string]$family, $servers) {
    $servers = @($servers)
    if ($servers.Count -eq 0) {
        & netsh interface $family set dnsservers name=$idx source=dhcp | Out-Null
        return
    }
    & netsh interface $family set dnsservers name=$idx source=static address=$($servers[0]) register=primary validate=no | Out-Null
    for ($i = 1; $i -lt $servers.Count; $i++) {
        & netsh interface $family add dnsservers name=$idx address=$($servers[$i]) index=$($i + 1) validate=no | Out-Null
    }
}

# Puts the lock's Wi-Fi settings back exactly as saved. Returns $true when the servers read back as saved.
function Restore-LockDns($saved) {
    $ok = $true
    foreach ($a in @($saved.adapters)) {
        $na = Find-Adapter $a.guid
        if (-not $na) { Write-Log ('the Wi-Fi adapter ' + $a.name + ' was not found'); $ok = $false; continue }
        try { Import-DohBranch $a.guid $a.doh } catch { Write-Log ('could not put the encrypted settings back: ' + $_.Exception.Message) }
        $want4 = @($a.v4) -join ','; $want6 = @($a.v6) -join ','
        $servers = @(@($a.v4) + @($a.v6) | Where-Object { $_ })
        try { Set-DnsClientServerAddress -InterfaceIndex $na.ifIndex -ServerAddresses $servers -ErrorAction Stop } catch { Write-Log ('Set-DnsClientServerAddress: ' + $_.Exception.Message) }
        $now = Get-StaticDns $a.guid
        if ((@($now.v4) -join ',') -ne $want4) { Set-DnsByNetsh $na.ifIndex 'ipv4' $a.v4 }
        if ((@($now.v6) -join ',') -ne $want6) { Set-DnsByNetsh $na.ifIndex 'ipv6' $a.v6 }
        $now = Get-StaticDns $a.guid
        if ((@($now.v4) -join ',') -ne $want4 -or (@($now.v6) -join ',') -ne $want6) {
            Write-Log ('servers did not read back as saved on ' + $a.name); $ok = $false
        }
    }
    Set-GlobalDoh $saved
    try { Clear-DnsClientCache } catch {}
    return $ok
}

# Steps the Wi-Fi off the lock: the network's own name servers, so its sign-in page can load.
function Clear-LockDns($saved) {
    foreach ($a in @($saved.adapters)) {
        $na = Find-Adapter $a.guid
        if (-not $na) { continue }
        try { Set-DnsClientServerAddress -InterfaceIndex $na.ifIndex -ResetServerAddresses -ErrorAction Stop } catch { Write-Log ('reset: ' + $_.Exception.Message) }
        $now = Get-StaticDns $a.guid
        if ($now.v4.Count) { Set-DnsByNetsh $na.ifIndex 'ipv4' @() }
        if ($now.v6.Count) { Set-DnsByNetsh $na.ifIndex 'ipv6' @() }
    }
    try { Clear-DnsClientCache } catch {}
}

function Restore-Browsers($relaxed) {
    foreach ($r in @($relaxed)) {
        if (-not $r -or -not $r.browser -or -not $r.restoreTo) { continue }
        try { Set-BrowserMode $r.browser $r.restoreTo } catch { Write-Log ('could not put ' + $r.browser + "'s setting back: " + $_.Exception.Message) }
    }
}

# ---------------------------------------------------------------------------------------------- checks

# Windows' own internet check: the exact text comes back only when the internet really works, not from a sign-in page.
function Test-Internet {
    try {
        $r = Invoke-WebRequest -Uri 'http://www.msftconnecttest.com/connecttest.txt' -UseBasicParsing -TimeoutSec 4 -MaximumRedirection 0 -ErrorAction Stop
        return ($r.StatusCode -eq 200 -and ([string]$r.Content).Trim() -eq 'Microsoft Connect Test')
    } catch { return $false }
}

# Asks NextDNS's own test page how this laptop's lookups reach it. 'checked' means encrypted and the right profile.
function Test-NextDns([string]$profileId, [int]$tries = 4) {
    $last = @{ check = 'no-answer'; detail = '' }
    for ($i = 0; $i -lt $tries; $i++) {
        try {
            $sub = -join (1..20 | ForEach-Object { [char](Get-Random -Minimum 97 -Maximum 123) })
            $r = Invoke-RestMethod -Uri "https://$sub.test.nextdns.io/" -UseBasicParsing -TimeoutSec 8 -ErrorAction Stop
            if ($r.status -eq 'ok') {
                if ([string]$r.protocol -ne 'DOH') { $last = @{ check = 'not-encrypted'; detail = [string]$r.protocol } }
                elseif ($profileId -and [string]$r.profile -ne $profileId) { $last = @{ check = 'other-profile'; detail = '' } }
                else { return @{ check = 'checked'; detail = '' } }
            } else { $last = @{ check = 'unconfigured'; detail = [string]$r.status } }
        } catch { $last = @{ check = 'no-answer'; detail = $_.Exception.Message } }
        if ($i -lt $tries - 1) { Start-Sleep -Seconds 5 }
    }
    return $last
}

# Puts everything back, checks it, and records how it went for the window on the desktop.
function Finish-Lock($saved, [string]$reason, $relaxed, [long]$openedAt) {
    Write-State @{ phase = 'locking'; openedAt = $openedAt; relaxed = @($relaxed); reason = $reason }
    Restore-Browsers $relaxed
    $ok = $false
    for ($i = 0; $i -lt 3 -and -not $ok; $i++) {
        if ($i) { Start-Sleep -Seconds 3 }
        $ok = Restore-LockDns $saved
    }
    Start-Sleep -Seconds 3
    $t = Test-NextDns ([string]$saved.profile)
    Write-Log ('lock back on (' + $reason + '): servers ' + $(if ($ok) { 'as saved' } else { 'NOT as saved' }) + ', NextDNS ' + $t.check + ' ' + $t.detail)
    Write-State @{ phase = 'locked'; openedAt = $openedAt; lockedAt = (Get-Now); reason = $reason; dnsOk = $ok; check = $t.check; detail = [string]$t.detail; relaxed = @() }
}

# ---------------------------------------------------------------------------------------------- what the window says

function Get-EndMessage($st) {
    if (-not $st) { return @('Something went wrong, so it is not clear whether the lock is back on.', 'Restart the laptop to be sure: a restart always puts the lock back.', 'Take a photo of this window for Claude.') }
    if (-not $st.dnsOk) {
        return @('The lock could not be put back fully.', 'Restart the laptop: the restart check tries again.', 'If this keeps happening, take a photo of this window for Claude.')
    }
    switch ([string]$st.check) {
        'checked' {
            if ($st.reason -eq 'restart') { return @('The laptop restarted during a sign-in, so the lock was put back on.', 'NextDNS confirms the lock is working.') }
            return @('Done. The internet works and the lock is back on.', 'NextDNS confirms the lock is working. You can close the sign-in window.')
        }
        'no-answer' {
            if ($st.reason -eq 'internet') {
                return @('You are signed in to the Wi-Fi and the lock is back on, but this network blocks NextDNS,', 'so the laptop has no internet here while it is locked. Use your phone''s hotspot instead.')
            }
            if ($st.reason -eq 'timeout') {
                return @('10 minutes went by without the internet working, so the lock is back on.', 'To try again, double-click Wi-Fi sign-in. If there was no sign-in page, use your phone''s hotspot.')
            }
            return @('The lock is back on, but NextDNS did not answer to confirm it.', 'That is normal while this Wi-Fi still needs signing in to. Double-click Wi-Fi sign-in to sign in.')
        }
        default {
            return @('The lock''s settings are back, but NextDNS reports something unexpected (' + [string]$st.check + ').', 'Take a photo of this window for Claude.')
        }
    }
}

function Show-LogTail {
    try {
        $lines = @(Get-Content -LiteralPath $LogFile -Encoding UTF8 | Select-Object -Last 6)
        if ($lines.Count) { Say; Say 'Last notes from the log:'; foreach ($l in $lines) { Say ('  ' + $l) } }
    } catch {}
}

function Open-SignInWindow {
    $url = 'http://www.msftconnecttest.com/redirect'
    try {
        Get-ChildItem -LiteralPath $env:TEMP -Directory -Filter 'WiFiSignIn-*' -ErrorAction SilentlyContinue |
            Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-1) } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    } catch {}
    $data = Join-Path $env:TEMP ('WiFiSignIn-' + (Get-Date -Format 'yyyyMMddHHmmss'))
    $pf86 = ${env:ProgramFiles(x86)}
    $candidates = @(
        (Join-Path $pf86 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $pf86 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe'))
    foreach ($exe in $candidates) {
        if ($exe -and (Test-Path -LiteralPath $exe)) {
            # A separate browser with its own temporary folder starts fresh, so it reads the relaxed setting.
            Start-Process -FilePath $exe -ArgumentList @("--user-data-dir=`"$data`"", '--no-first-run', '--no-default-browser-check', '--new-window', $url)
            return $true
        }
    }
    Start-Process $url
    return $false
}

# ---------------------------------------------------------------------------------------------- the modes

function Invoke-Icon {
    try { $Host.UI.RawUI.WindowTitle = 'Wi-Fi sign-in' } catch {}
    Write-Host
    Say 'Wi-Fi sign-in'
    Say '-------------'
    Say 'This lets the laptop join Wi-Fi that has a sign-in page, like an airport lounge or a hotel.'
    Say 'It does not change the lock''s rules, the learning apps or NextDNS. The lock comes back on by'
    Say 'itself as soon as the internet works, or after 10 minutes, or if the laptop restarts.'
    Write-Host

    $saved = Read-Json $SavedFile
    if (-not $saved -or @($saved.adapters).Count -eq 0) {
        Say 'Wi-Fi sign-in is not set up properly on this laptop, so nothing was changed.'
        Say 'Run the set-up again from the website, or ask Claude.'
        Wait-Key; return
    }
    $up = @(@($saved.adapters) | ForEach-Object { Find-Adapter $_.guid } | Where-Object { $_ -and $_.Status -eq 'Up' })
    if ($up.Count -eq 0) {
        Say 'The laptop is not connected to any Wi-Fi yet, so nothing was changed.'
        Say 'Connect to the Wi-Fi first as usual (it will say No internet, which is fine),'
        Say 'then double-click Wi-Fi sign-in again.'
        Wait-Key; return
    }

    Say 'Step 1. Windows will ask for the Dad password.'
    $code = -1
    try {
        $p = Start-Process -FilePath $PsExe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', "`"$Self`"", '-Open') `
                           -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ErrorAction Stop
        $code = $p.ExitCode
    } catch {
        Write-Host
        Say 'Nothing was changed: Windows did not get the Dad password.'
        Wait-Key; return
    }
    if ($code -ne 0) {
        Write-Host
        switch ($code) {
            3 { Say 'Wi-Fi sign-in is not set up properly on this laptop, so nothing was changed. Run the set-up again.' }
            4 { Say 'The laptop is not connected to any Wi-Fi, so nothing was changed. Connect first, then try again.' }
            5 { Say 'Part of the set-up is missing, so the lock was left on. Run the set-up again from the website.' }
            default { Say ('Something went wrong (code ' + $code + '). The lock was put back on.'); Say 'Take a photo of this window for Claude.'; Show-LogTail }
        }
        Wait-Key; return
    }

    $st = Read-Json $StateFile
    $opened = 0; if ($st) { $opened = [long]$st.openedAt }
    Write-Host
    Say 'Step 2. The sign-in page is opening in a separate browser window. Accept the terms there'
    Say '        (tick the box, or click Connect). If it shows a news page instead, there was no'
    Say '        sign-in page to accept, and that is fine.'
    [void](Open-SignInWindow)
    Write-Host
    Say 'Step 3. Waiting for the internet to work, then the lock goes back on by itself.'
    Wait-ForLock $opened
    Wait-Key
}

# Which browsers have the secure lookup setting, and what to put back. If an earlier run was cut short and left
# it off, the setting saved at set-up time is what goes back.
function Get-Relaxed($saved) {
    $relaxed = @()
    foreach ($b in $Browsers.Keys) {
        $cur = Get-BrowserMode $b
        $orig = ''
        if ($saved.browsers) { $orig = [string]$saved.browsers.$b }
        $to = ''
        if ($cur -and $cur -ne 'off') { $to = $cur } elseif ($orig -and $orig -ne 'off') { $to = $orig }
        if ($to) { $relaxed += [pscustomobject]@{ browser = $b; restoreTo = $to } }
    }
    return $relaxed   # unrolls into the pipeline: callers wrap it in @()
}

# Follows the state file until the lock is back on, then says how it went.
function Wait-ForLock([long]$opened) {
    $deadline = (Get-Now) + $MaxSeconds + 150
    $done = $null
    while ((Get-Now) -lt $deadline) {
        Start-Sleep -Seconds 2
        $st = Read-Json $StateFile
        if ($st -and $st.phase -eq 'locked' -and [long]$st.lockedAt -ge $opened) { $done = $st; break }
        $left = [Math]::Max(0, $MaxSeconds - ((Get-Now) - $opened))
        $text = 'Still waiting. The lock goes back on by itself in about ' + [Math]::Ceiling($left / 60) + ' min.'
        if ($st -and $st.phase -eq 'locking') { $text = 'Putting the lock back on and checking it with NextDNS...' }
        Write-Host ("`r  " + $text.PadRight(78)) -NoNewline
    }
    Write-Host ("`r" + ''.PadRight(80))
    if ($done) { foreach ($l in (Get-EndMessage $done)) { Say $l } }
    else {
        Say 'The lock should be back on by now, but the laptop has not confirmed it.'
        Say 'Restart the laptop to be sure: a restart always puts the lock back.'
        Say 'Take a photo of this window for Claude.'
        Show-LogTail
    }
}

function Invoke-Open {
    if (-not (Test-Admin)) { exit 10 }
    $saved = Read-Json $SavedFile
    if (-not $saved -or @($saved.adapters).Count -eq 0) { exit 3 }
    $up = @(@($saved.adapters) | ForEach-Object { Find-Adapter $_.guid } | Where-Object { $_ -and $_.Status -eq 'Up' })
    if ($up.Count -eq 0) { exit 4 }
    try { Stop-ScheduledTask -TaskName $TaskWatch -ErrorAction SilentlyContinue } catch {}

    $relaxed = @(Get-Relaxed $saved)
    $opened = Get-Now
    Write-State @{ phase = 'open'; openedAt = $opened; relaxed = @($relaxed); by = [string]$env:USERNAME }
    Write-Log ('opened by ' + $env:USERNAME + '; browsers relaxed: ' + ((@($relaxed) | ForEach-Object { $_.browser }) -join ', '))
    try {
        Clear-LockDns $saved
        foreach ($r in $relaxed) { Set-BrowserMode $r.browser 'off' }
        Start-ScheduledTask -TaskName $TaskWatch -ErrorAction Stop
    } catch {
        Write-Log ('could not open: ' + $_.Exception.Message + '. Putting the lock back.')
        Finish-Lock $saved 'error' $relaxed $opened
        if ($_.Exception.Message -match 'task|cannot find|not found|0x80070002') { exit 5 }
        exit 6
    }
    exit 0
}

function Invoke-Watch {
    $st = Read-Json $StateFile
    if (-not $st -or $st.phase -ne 'open') { return }
    $saved = Read-Json $SavedFile
    if (-not $saved) { Write-Log 'watch: no saved settings'; return }
    $opened = [long]$st.openedAt
    $relaxed = @($st.relaxed)
    $browsersBack = $false
    $reason = 'timeout'
    while ($true) {
        $age = (Get-Now) - $opened
        if (-not $browsersBack -and $age -ge $OpenSeconds) { Restore-Browsers $relaxed; $browsersBack = $true }
        if ($age -ge $OpenSeconds -and (Test-Internet)) { $reason = 'internet'; break }
        if ($age -ge $MaxSeconds) { $reason = 'timeout'; break }
        $now = Read-Json $StateFile
        if ($now -and [long]$now.openedAt -ne $opened) { return }   # a newer sign-in took over
        Start-Sleep -Seconds 3
    }
    Finish-Lock $saved $reason $relaxed $opened
}

# How many times the lock has stepped aside by itself in the last hour.
function Get-AutoOpens {
    $a = Read-Json $AutoFile
    $cut = (Get-Now) - 3600
    $list = @()
    if ($a) { $list = @(@($a.opens) | Where-Object { $_ -and [long]$_ -gt $cut } | ForEach-Object { [long]$_ }) }
    return $list   # unrolls into the pipeline: callers wrap it in @()
}

# Runs as SYSTEM each time the Wi-Fi connects. On an ordinary network the internet works under the lock within a few
# seconds and nothing is done. If it still does not work after 30 seconds, the Wi-Fi most likely has a sign-in page
# the lock is hiding, so the lock steps aside exactly as -Open does, the page opens for whoever is signed in, and the
# lock goes back on as soon as the internet works or after 10 minutes. A login cannot ask for any of this.
function Invoke-Auto {
    $saved = Read-Json $SavedFile
    if (-not $saved -or @($saved.adapters).Count -eq 0) { return }
    $st = Read-Json $StateFile
    if ($st -and $st.phase -ne 'locked') { return }          # a sign-in is already open or being closed
    $start = Get-Now
    while ($true) {
        if (Test-Internet) { return }
        if (((Get-Now) - $start) -ge $AutoWait) { break }
        Start-Sleep -Seconds 3
    }
    $up = @(@($saved.adapters) | ForEach-Object { Find-Adapter $_.guid } | Where-Object { $_ -and $_.Status -eq 'Up' })
    if ($up.Count -eq 0) { return }                          # not on any Wi-Fi: nothing to sign in to
    $onLock = $false
    foreach ($a in @($saved.adapters)) { $d = Get-StaticDns $a.guid; if ($d.v4.Count -or $d.v6.Count) { $onLock = $true } }
    if (-not $onLock) { Write-Log 'new Wi-Fi check: the Wi-Fi is not on the lock''s settings, so nothing was changed'; return }
    $st = Read-Json $StateFile
    if ($st -and $st.phase -ne 'locked') { return }
    $opens = @(Get-AutoOpens)
    if ($opens.Count -ge $AutoPerHour) {
        Write-Log ('new Wi-Fi check: no internet, but the lock has already stepped aside ' + $opens.Count + ' times this hour, so it stays on')
        return
    }
    Write-Json $AutoFile @{ opens = @($opens + (Get-Now)) }

    $relaxed = @(Get-Relaxed $saved)
    $opened = Get-Now
    Write-State @{ phase = 'open'; openedAt = $opened; relaxed = @($relaxed); by = 'new Wi-Fi check' }
    Write-Log ('new Wi-Fi check: no internet after ' + $AutoWait + ' seconds, so the lock stepped aside for a sign-in page; browsers relaxed: ' + ((@($relaxed) | ForEach-Object { $_.browser }) -join ', '))
    try {
        Clear-LockDns $saved
        foreach ($r in $relaxed) { Set-BrowserMode $r.browser 'off' }
    } catch {
        Write-Log ('new Wi-Fi check could not open: ' + $_.Exception.Message + '. Putting the lock back.')
        Finish-Lock $saved 'error' $relaxed $opened
        return
    }
    try { Start-ScheduledTask -TaskName $TaskPage -ErrorAction Stop } catch { Write-Log ('could not show the sign-in page window: ' + $_.Exception.Message) }
    Invoke-Watch
}

# Runs as whoever is signed in, started by the new Wi-Fi check: opens the sign-in page and shows how it went.
# It changes nothing itself, so running it by hand does nothing.
function Invoke-Page {
    try { $Host.UI.RawUI.WindowTitle = 'Wi-Fi sign-in' } catch {}
    $st = Read-Json $StateFile
    if (-not $st -or $st.phase -eq 'locked') { return }
    $opened = [long]$st.openedAt
    Write-Host
    Say 'Wi-Fi sign-in'
    Say '-------------'
    Say 'This Wi-Fi is not giving the laptop any internet yet. It probably has a sign-in page,'
    Say 'like a hotel or an airport lounge.'
    Write-Host
    Say 'Step 1. The sign-in page is opening in a separate browser window. Accept the terms there'
    Say '        (tick the box, type the room number or password, or click Connect).'
    Say '        If no sign-in page shows, this Wi-Fi may simply have no internet.'
    [void](Open-SignInWindow)
    Write-Host
    Say 'Step 2. Waiting for the internet to work. The lock goes back on by itself.'
    Wait-ForLock $opened
    Wait-Key
}

# The Wi-Fi-connected trigger for the new Wi-Fi check: Windows' own "network connected" and "Wi-Fi connected" events.
function New-WifiTrigger {
    $query = '<QueryList>' +
        '<Query Id="0" Path="Microsoft-Windows-NetworkProfile/Operational"><Select Path="Microsoft-Windows-NetworkProfile/Operational">*[System[(EventID=10000)]]</Select></Query>' +
        '<Query Id="1" Path="Microsoft-Windows-WLAN-AutoConfig/Operational"><Select Path="Microsoft-Windows-WLAN-AutoConfig/Operational">*[System[(EventID=8001)]]</Select></Query>' +
        '</QueryList>'
    $class = Get-CimClass -ClassName MSFT_TaskEventTrigger -Namespace 'Root/Microsoft/Windows/TaskScheduler' -ErrorAction Stop
    $ev = New-CimInstance -CimClass $class -ClientOnly
    $ev.Enabled = $true
    $ev.Subscription = $query
    $ev.Delay = 'PT3S'
    return $ev
}

# The two tasks that make the lock step aside by itself. Each is tried on its own, so one failing leaves the rest
# of the set-up (and the icon, which needs the Dad password) working. Returns what could not be added.
function Register-AutoTasks([string]$arg) {
    $failed = @()
    $set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 20) -MultipleInstances IgnoreNew
    try {
        $pr = New-ScheduledTaskPrincipal -UserId 'NT AUTHORITY\SYSTEM' -LogonType ServiceAccount -RunLevel Highest
        Register-ScheduledTask -TaskName $TaskAuto -Action (New-ScheduledTaskAction -Execute $PsExe -Argument ($arg + ' -Auto')) -Trigger @((New-WifiTrigger), (New-ScheduledTaskTrigger -AtLogOn)) `
            -Principal $pr -Settings $set -Description 'Wi-Fi sign-in: when a newly joined Wi-Fi gives no internet, steps the lock aside for its sign-in page, then puts it back.' -Force -ErrorAction Stop | Out-Null
    } catch { Write-Log ('could not add the new Wi-Fi check: ' + $_.Exception.Message); $failed += 'the new Wi-Fi check' }
    try {
        $visible = '-NoProfile -ExecutionPolicy Bypass -File "' + $Self + '" -Page'
        $users = New-ScheduledTaskPrincipal -GroupId 'S-1-5-32-545' -RunLevel Limited
        Register-ScheduledTask -TaskName $TaskPage -Action (New-ScheduledTaskAction -Execute $PsExe -Argument $visible) -Principal $users -Settings $set `
            -Description 'Wi-Fi sign-in: shows the sign-in page to whoever is signed in. Changes nothing itself.' -Force -ErrorAction Stop | Out-Null
    } catch { Write-Log ('could not add the sign-in page window: ' + $_.Exception.Message); $failed += 'the sign-in page window' }
    return $failed   # unrolls into the pipeline: callers wrap it in @()
}

function Invoke-Boot([string]$reason, [switch]$Force) {
    $st = Read-Json $StateFile
    if ($st -and $st.phase -eq 'locked' -and -not $Force) { return }
    $saved = Read-Json $SavedFile
    if (-not $saved) { return }
    $relaxed = @(); $opened = 0
    if ($st) { $relaxed = @($st.relaxed); $opened = [long]$st.openedAt }
    Finish-Lock $saved $reason $relaxed $opened
}

function Invoke-Install {
    Write-Host
    Say 'Wi-Fi sign-in set-up'
    Say '--------------------'
    if (-not (Test-Admin)) { Say 'This part needs the Dad password. Open the set-up file again.'; exit 1 }
    Say 'This does not change the lock''s rules, NextDNS, the learning apps or anyone''s files.'
    Write-Host
    $now = Get-LockNow
    $old = Read-Json $SavedFile
    if (@($now.adapters).Count -eq 0) {
        if ($old -and @($old.adapters).Count) {
            Say 'The Wi-Fi is off the lock''s settings right now, so the ones saved earlier are put back.'
            $now = $old
            [void](Restore-LockDns $old)
        } else {
            Say 'This laptop''s Wi-Fi is not on the lock''s settings right now, so there is nothing to save,'
            Say 'and nothing was changed. Put the lock''s settings back on the Wi-Fi first, or ask Claude.'
            exit 2
        }
    }
    if (@($now.templates).Count -eq 0) { Say 'Note: no encrypted (DNS over HTTPS) settings were found. They will be put back as they are.' }
    Write-Json $SavedFile $now
    Set-GlobalDoh $now

    $arg = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $Self + '"'
    $pr  = New-ScheduledTaskPrincipal -UserId 'NT AUTHORITY\SYSTEM' -LogonType ServiceAccount -RunLevel Highest
    $set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 20) -MultipleInstances IgnoreNew
    Register-ScheduledTask -TaskName $TaskWatch -Action (New-ScheduledTaskAction -Execute $PsExe -Argument ($arg + ' -Watch')) -Principal $pr -Settings $set `
        -Description 'Wi-Fi sign-in: puts the lock back on once the internet works, or after 10 minutes.' -Force | Out-Null
    Register-ScheduledTask -TaskName $TaskBoot -Action (New-ScheduledTaskAction -Execute $PsExe -Argument ($arg + ' -Boot')) -Trigger (New-ScheduledTaskTrigger -AtStartup) `
        -Principal $pr -Settings $set -Description 'Wi-Fi sign-in: puts the lock back on if the laptop restarted during a sign-in.' -Force | Out-Null

    $autoFailed = @(Register-AutoTasks $arg)

    $desk = [Environment]::GetFolderPath('CommonDesktopDirectory')
    $ws = New-Object -ComObject WScript.Shell
    $lnk = $ws.CreateShortcut((Join-Path $desk 'Wi-Fi sign-in.lnk'))
    $lnk.TargetPath = $PsExe
    $lnk.Arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + $Self + '"'
    $lnk.WorkingDirectory = $Dir
    $lnk.IconLocation = (Join-Path $env:SystemRoot 'System32\netshell.dll') + ',90'
    $lnk.Description = 'Join Wi-Fi that has a sign-in page. Needs the Dad password. The lock comes back on by itself.'
    $lnk.Save()

    Write-State @{ phase = 'locked'; openedAt = 0; lockedAt = (Get-Now); reason = 'installed'; dnsOk = $true; check = ''; relaxed = @() }
    Write-Log ('installed version ' + $Version + ' by ' + $env:USERNAME)

    $n = @($now.adapters)[0]
    Say ('Done. Saved the lock''s settings from the Wi-Fi (' + $n.name + '): ' + @($n.v4).Count + ' IPv4 and ' + @($n.v6).Count + ' IPv6 servers,')
    Say ('' + @($now.templates).Count + ' with encrypted lookups' + $(if ($now.profile) { ', NextDNS profile found.' } else { '.' }))
    $bl = @($Browsers.Keys | Where-Object { $m = [string]$now.browsers.$_; $m -and $m -ne 'off' })
    if ($bl.Count) { Say ('Browser lookup settings it will relax for 20 seconds during a sign-in: ' + ($bl -join ' and ') + '.') }
    Write-Host
    if ($autoFailed.Count -eq 0) {
        Say 'From now on, when this laptop joins a Wi-Fi that gives it no internet for 30 seconds, the lock'
        Say 'steps aside by itself, the sign-in page opens, and the lock goes back on once the internet works.'
        Say 'Nobody needs the Dad password for that.'
    } else {
        Say ('Could not add ' + ($autoFailed -join ' or ') + ', so signing in still needs the icon and the Dad password.')
        Say 'Take a photo of this window for Claude.'
        Show-LogTail
    }
    Write-Host
    Say 'There is also a "Wi-Fi sign-in" icon on every login''s desktop, which needs the Dad password.'
    Say 'Test it once now: double-click the icon. Within a minute it should say the lock is back on'
    Say 'and that NextDNS confirms it.'
}

function Invoke-Uninstall {
    Write-Host
    Say 'Removing Wi-Fi sign-in'
    Say '----------------------'
    if (-not (Test-Admin)) { Say 'This needs the Dad password.'; exit 1 }
    $st = Read-Json $StateFile
    if ($st -and $st.phase -ne 'locked') {
        Say 'A sign-in was still open, so the lock is put back first.'
        Invoke-Boot 'removing'
        $st = Read-Json $StateFile
        if (-not $st -or -not $st.dnsOk) { Say 'The lock could not be put back, so nothing was removed. Take a photo for Claude.'; exit 1 }
    }
    foreach ($t in @($TaskWatch, $TaskBoot, $TaskAuto, $TaskPage)) { try { Unregister-ScheduledTask -TaskName $t -Confirm:$false -ErrorAction Stop } catch {} }
    try { Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) 'Wi-Fi sign-in.lnk') -Force -ErrorAction Stop } catch {}
    try { Remove-Item -LiteralPath $AutoFile -Force -ErrorAction Stop } catch {}
    Say 'Removed the icon and the tasks. The lock itself is unchanged.'
    exit 0
}

function Invoke-Inspect {
    Write-Host
    Say ('Wi-Fi sign-in ' + $Version + ': read-only check. Nothing is changed.')
    Write-Host
    $wifi = Get-WifiAdapters
    if ($wifi.Count -eq 0) { Say 'No Wi-Fi adapter found.' }
    foreach ($a in $wifi) {
        $d = Get-StaticDns ([string]$a.InterfaceGuid)
        $items = @(Export-DohBranch ([string]$a.InterfaceGuid))
        Say ('Wi-Fi adapter "' + $a.Name + '", ' + $a.Status + ': ' + $d.v4.Count + ' IPv4 and ' + $d.v6.Count + ' IPv6 servers typed in by hand; ' + @($items).Count + ' encrypted-lookup entries.')
    }
    $now = Get-LockNow
    Say ('Lock settings found on the Wi-Fi: ' + $(if (@($now.adapters).Count) { 'yes' } else { 'no (the Wi-Fi is on Automatic)' }))
    Say ('Servers with an encrypted template: ' + @($now.templates).Count + '. NextDNS profile: ' + $(if ($now.profile) { 'found (not shown)' } else { 'not found' }) + '.')
    foreach ($b in $Browsers.Keys) { $m = [string]$now.browsers.$b; Say ($b + ' secure lookup policy: ' + $(if ($m) { $m } else { 'not set' })) }
    Say ('Set up already: ' + $(if (Test-Path -LiteralPath $SavedFile) { 'yes' } else { 'no' }))
    foreach ($t in @($TaskWatch, $TaskBoot, $TaskAuto, $TaskPage)) {
        $have = $false
        try { $have = [bool](Get-ScheduledTask -TaskName $t -ErrorAction Stop) } catch {}
        Say ('Task "' + $t + '": ' + $(if ($have) { 'there' } else { 'not there' }))
    }
    Say ('Times the lock stepped aside by itself in the last hour: ' + @(Get-AutoOpens).Count + ' (at most ' + $AutoPerHour + ')')
    $st = Read-Json $StateFile
    if ($st) { Say ('State: ' + $st.phase + ', ' + $st.reason + ', ' + $st.check) }
    Say ('The internet works: ' + $(if (Test-Internet) { 'yes' } else { 'no' }))
    $t = Test-NextDns ([string]$now.profile) 1
    Say ('NextDNS says: ' + $t.check)
    Say ('Would the set-up work here: ' + $(if (@($now.adapters).Count) { 'yes' } else { 'no, it would stop and change nothing' }))
}

function Invoke-Preview {
    $cases = @(
        @{ dnsOk = $true;  check = 'checked';      reason = 'internet' },
        @{ dnsOk = $true;  check = 'checked';      reason = 'restart' },
        @{ dnsOk = $true;  check = 'no-answer';    reason = 'internet' },
        @{ dnsOk = $true;  check = 'no-answer';    reason = 'timeout' },
        @{ dnsOk = $true;  check = 'no-answer';    reason = 'error' },
        @{ dnsOk = $true;  check = 'other-profile'; reason = 'internet' },
        @{ dnsOk = $false; check = 'checked';      reason = 'internet' })
    foreach ($c in $cases) {
        Write-Host ('--- ' + $c.reason + ' / ' + $c.check + ' / servers ok ' + $c.dnsOk)
        foreach ($l in (Get-EndMessage ([pscustomobject]$c))) { Say $l }
    }
    Write-Host '--- no state'
    foreach ($l in (Get-EndMessage $null)) { Say $l }
}

# ---------------------------------------------------------------------------------------------- start

if ($Open)          { Invoke-Open }
elseif ($Auto)      { try { Invoke-Auto } catch { Write-Log ('new Wi-Fi check failed: ' + $_.Exception.Message); Invoke-Boot 'error' } }
elseif ($Page)      { try { Invoke-Page } catch { Say ('Something went wrong: ' + $_.Exception.Message); Wait-Key } }
elseif ($Watch)     { try { Invoke-Watch } catch { Write-Log ('watch failed: ' + $_.Exception.Message); Invoke-Boot 'error' } }
elseif ($Boot)      { try { Invoke-Boot 'restart' } catch { Write-Log ('restart check failed: ' + $_.Exception.Message) } }
elseif ($Lock)      { if (-not (Test-Admin)) { exit 10 }; Invoke-Boot 'by-hand' -Force }
elseif ($Install)   { try { Invoke-Install } catch { Say ('Something went wrong: ' + $_.Exception.Message); Say 'Take a photo of this window for Claude.'; exit 1 } }
elseif ($Uninstall) { Invoke-Uninstall }
elseif ($Inspect)   { Invoke-Inspect }
elseif ($Preview)   { Invoke-Preview }
else                { Invoke-Icon }
