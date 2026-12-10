# Run in Windows PowerShell as Administrator. Stop with Ctrl+C.
[CmdletBinding()]
param([switch]$Cleanup)
$ErrorActionPreference = 'Stop'
$root = 'F:\Nexora foodcurt'
$rule = 'FoodCurt-Hotspot-3010-Session'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
if (-not ([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Open PowerShell as Administrator.'
}
if ($Cleanup) {
    Get-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    Write-Host 'FoodCurt session rule is absent.'
    return
}
if (-not (Test-Path -LiteralPath (Join-Path $root 'next.config.mjs') -PathType Leaf)) { throw "Project config not found: $root" }
$wifi = Get-NetIPConfiguration -InterfaceAlias 'Wi-Fi'
$gateways = @($wifi.IPv4DefaultGateway.NextHop | Where-Object { $_ } | Select-Object -Unique)
if ($gateways.Count -ne 1 -or $wifi.NetAdapter.Status -ne 'Up') { throw 'Connect Wi-Fi to the phone hotspot first.' }
$addresses = @(Get-NetIPAddress -InterfaceIndex $wifi.InterfaceIndex -AddressFamily IPv4 -AddressState Preferred | Where-Object { -not $_.SkipAsSource -and $_.IPAddress -notmatch '^(169\.254\.|127\.)' })
if ($addresses.Count -ne 1) { throw 'Expected exactly one usable Wi-Fi IPv4 address.' }
$ip = $addresses[0].IPAddress
$gateway = $gateways[0]
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$entry = Join-Path $PSScriptRoot 'relay.cjs'
if (-not (Test-Path -LiteralPath $entry -PathType Leaf)) { throw 'Keep relay.cjs beside this script.' }
& $node --check $entry
if ($LASTEXITCODE -ne 0) { throw 'Relay syntax check failed.' }
if (Get-NetTCPConnection -State Listen -LocalPort 3010 -ErrorAction SilentlyContinue) { throw 'Port 3010 is already listening. Stop your previous relay in its own window.' }
& curl.exe --noproxy '*' -fsS --max-time 8 -o NUL 'http://127.0.0.1:3000/login'
if ($LASTEXITCODE -ne 0) { throw 'FoodCurt is not responding locally on port 3000. No rule added.' }
if (Get-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue) { throw 'Session rule already exists. If no session is running, use -Cleanup first.' }
Write-Host "Wi-Fi: $ip; gateway: $gateway"
if ($ip -ne '192.168.180.233') { Write-Warning "New IP: ensure $ip is in allowedDevOrigins before testing interactive controls." }
if ((Read-Host 'Confirm Wi-Fi is your phone hotspot; type YES to open the temporary rule') -cne 'YES') { return }
$created = $false
try {
    New-NetFirewallRule -Name $rule -DisplayName $rule -Direction Inbound -Action Allow -Protocol TCP -Profile Any -Program $node -InterfaceAlias 'Wi-Fi' -LocalAddress $ip -LocalPort 3010 -RemoteAddress $gateway | Out-Null
    $created = $true
    & $node $entry $ip
    if ($LASTEXITCODE -ne 0) { throw 'Relay stopped with an error.' }
} finally {
    if ($created) {
        Remove-NetFirewallRule -Name $rule
        Write-Host 'Temporary firewall rule removed.'
    }
}
