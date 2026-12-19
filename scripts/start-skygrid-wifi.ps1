#requires -Version 5.1
[CmdletBinding()]
param(
    [ValidateNotNullOrEmpty()]
    [string]$InterfaceAlias
)

$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') {
    throw 'This launcher requires Windows. See docs/wifi-3000.md for the manual Node command.'
}

# IF_TYPE_IEEE80211 is 71. Avoid guessing by a localized adapter name.
$adapters = @(Get-NetAdapter -Physical | Where-Object {
    $_.InterfaceType -eq 71 -and $_.Status -eq 'Up' -and
    (-not $InterfaceAlias -or $_.Name -eq $InterfaceAlias)
})
$profiles = @(Get-NetConnectionProfile)
$addresses = @(Get-NetIPAddress -AddressFamily IPv4 -AddressState Preferred)
$candidates = @(foreach ($adapter in $adapters) {
    $connected = @($profiles | Where-Object { $_.InterfaceIndex -eq $adapter.InterfaceIndex })
    if ($connected.Count -ne 1 -or $connected[0].NetworkCategory -ne 'Private') {
        continue
    }

    foreach ($address in $addresses) {
        if ($address.InterfaceIndex -ne $adapter.InterfaceIndex -or $address.SkipAsSource) {
            continue
        }
        $bytes = ([System.Net.IPAddress]$address.IPAddress).GetAddressBytes()
        if ($bytes[0] -eq 10 -or
            ($bytes[0] -eq 172 -and $bytes[1] -ge 16 -and $bytes[1] -le 31) -or
            ($bytes[0] -eq 192 -and $bytes[1] -eq 168)) {
            $address.IPAddress
        }
    }
})

if ($candidates.Count -eq 0) {
    throw 'No connected physical Wi-Fi adapter with a Private profile and a usable private IPv4 address was found.'
}
if ($candidates.Count -ne 1) {
    throw 'Multiple Wi-Fi addresses matched. Specify -InterfaceAlias for one adapter with a single eligible address.'
}

$nodePath = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$version = & $nodePath --version
if ($LASTEXITCODE -ne 0 -or $version -notmatch '^v([0-9]+)\.' -or [int]$Matches[1] -lt 22) {
    throw 'Node.js 22 or newer is required.'
}
$entry = Join-Path $PSScriptRoot 'skygrid-wifi.mjs'
& $nodePath $entry $candidates[0]
exit $LASTEXITCODE
