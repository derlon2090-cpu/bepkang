$ErrorActionPreference = 'Stop'
$runner = Join-Path $PSScriptRoot 'run-training.mjs'
$action = New-ScheduledTaskAction -Execute (Get-Command node.exe).Source -Argument ('"' + $runner + '"') -WorkingDirectory (Split-Path -Parent $PSScriptRoot)
$trigger = New-ScheduledTaskTrigger -Daily -At ([DateTime]::Today.AddHours(6))
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2)
Register-ScheduledTask -TaskName 'KangarooDailyTraining' -Action $action -Trigger $trigger -Settings $settings -Description 'Run the local solver smoke test and capped Kangaroo training batch.'
