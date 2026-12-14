param(
    [ValidatePattern("^[a-zA-Z0-9._-]{1,30}$")]
    [string]$Label = "scan"
)

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "Peripheral Hub - read-only USB inventory" -ForegroundColor Cyan
Write-Host "No device settings are changed. No full instance IDs or serials are printed."
Write-Host ""

$rows = @(
    Get-PnpDevice -PresentOnly | ForEach-Object {
        $instanceId = [string]$_.InstanceId

        if ($instanceId -match 'VID_([0-9A-Fa-f]{4})&PID_([0-9A-Fa-f]{4})') {
            $vid = $Matches[1].ToUpperInvariant()
            $productId = $Matches[2].ToUpperInvariant()

            [PSCustomObject]@{
                Class        = $_.Class
                FriendlyName = $_.FriendlyName
                VID          = "0x$vid"
                PID          = "0x$productId"
                Status       = $_.Status
            }
        }
    }
)

if (-not $rows -or $rows.Count -eq 0) {
    Write-Host "No present PnP devices with USB VID/PID strings were found." -ForegroundColor Yellow
    exit 0
}

$rows = $rows | Sort-Object VID, PID, FriendlyName, Class -Unique
$rows | Format-Table -AutoSize

$desktop = [Environment]::GetFolderPath("Desktop")
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$outFile = Join-Path $desktop "peripheral-hub-usb-$Label-$timestamp.csv"
$rows | Export-Csv -Path $outFile -NoTypeInformation -Encoding UTF8

Write-Host ""
Write-Host "Saved: $outFile" -ForegroundColor Green
Write-Host "Note: several rows may belong to interfaces of one physical device."
