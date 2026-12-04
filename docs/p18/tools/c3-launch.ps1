# P18-C3A isolated review window: own user-data / extensions folders, CDP port, profile-only diagnostics on.
# Usage: powershell -File c2b-launch.ps1 -Workspace <folder> [-Port 9352] [-Profile C:\dev\p13\p18c3-review]
param([Parameter(Mandatory = $true)][string]$Workspace, [int]$Port = 9353, [string]$Profile = "C:\dev\p13\p18c3-review")
if (Test-Path "$Profile\STOP") { Write-Output "stopped (STOP file)"; exit 0 }
$env:COGIC_PIPELINE_PROFILE = "$Profile\pipeline.jsonl"
$p = Start-Process -FilePath "$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe" -ArgumentList @("`"$Workspace`"", "--user-data-dir=`"$Profile\user-data`"", "--extensions-dir=`"$Profile\extensions`"", '--new-window', "--remote-debugging-port=$Port") -PassThru
Write-Output "pid $($p.Id)"
