# Nightly grader for the PGL Major live test (run by Windows Task Scheduler).
# Grades both locked brackets, writes a log, and shows a Windows notification.
# Read-only: never commits or changes picks.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root ".cache\major"
New-Item -ItemType Directory -Force $logDir | Out-Null
$log = Join-Path $logDir ("grade-" + (Get-Date -Format "yyyy-MM-dd") + ".txt")

Push-Location $root
try {
  $out = & pnpm --silent --filter "@clutch/agent" grade:major 2>&1 | Out-String
} finally {
  Pop-Location
}
$out | Out-File -Encoding utf8 $log

$summary = ($out -split "`n" | Where-Object { $_ -like "SUMMARY *" } | Select-Object -Last 1)
if ($summary) { $summary = $summary.Substring(8).Trim() } else { $summary = "Grader failed - see $log" }

# Windows toast (no modules needed; uses PowerShell's app id so it shows on Windows 11)
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
$xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
$text = $xml.GetElementsByTagName("text")
$text.Item(0).AppendChild($xml.CreateTextNode("Clutch · PGL Major picks")) | Out-Null
$text.Item(1).AppendChild($xml.CreateTextNode("$summary  ·  localhost:3000/major")) | Out-Null
$appId = "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe"
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show(
  [Windows.UI.Notifications.ToastNotification]::new($xml))
