# One-time setup: registers a Windows scheduled task that runs auto-apply.ps1
# every 5 minutes as you (and catches up after the PC was off), so it uses your normal git login.
#
#   powershell -ExecutionPolicy Bypass -File scripts\autopush\install.ps1
#
# Remove it later with:
#   Unregister-ScheduledTask -TaskName 'BattleCats AutoApply' -Confirm:$false

$vbs = Join-Path $PSScriptRoot 'run-hidden.vbs'
$action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "`"$vbs`""
$every5 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30)

Register-ScheduledTask -TaskName 'BattleCats AutoApply' -Action $action -Trigger $every5 `
  -Settings $settings -Description 'Applies Claude patches from _pending, type-checks, and pushes.' -Force | Out-Null

Start-ScheduledTask -TaskName 'BattleCats AutoApply'
Write-Host "Installed. It runs every 5 minutes. Log: $(Join-Path $PSScriptRoot 'auto-apply.log')"
