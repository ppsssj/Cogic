[CmdletBinding()]
param([Parameter(Mandatory = $true)][string]$OutputDirectory, [switch]$Live)

$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/measure-memory.ps1"
if (Test-Path -LiteralPath $OutputDirectory) { throw 'Use a new output directory.' }
New-Item -ItemType Directory -Path $OutputDirectory | Out-Null
$outputPath = (Resolve-Path -LiteralPath $OutputDirectory).Path

function Assert-Prm($Condition, [string]$Description) {
    if (-not $Condition) { throw $Description }
}

function Read-TestLog([string]$Name) {
    Get-Content -LiteralPath (Join-Path $outputPath $Name) | ForEach-Object { ConvertFrom-Json -InputObject $_ }
}

function New-TestProcess($Id, $Parent, $Seconds, $Hint = 'Unknown') {
    [pscustomobject]@{
        pid = $Id; parentPid = $Parent; startedUtc = ([datetimeoffset]'2026-01-01T00:00:00Z').AddSeconds($Seconds).UtcDateTime.ToString('o')
        hint = $Hint
    }
}

# Avoid collision with the real sampler PID in the injected topology.
$offset = 2000000
$root = New-TestProcess ($offset + 1) 0 0
$extension = New-TestProcess ($offset + 2) $root.pid 1 'ExtensionHost'
$renderer = New-TestProcess ($offset + 3) $root.pid 2 'UnattributedRenderer'
$gpu = New-TestProcess ($offset + 4) $root.pid 3 'GpuProcess'
$syntax = New-TestProcess ($offset + 5) $extension.pid 5 'TypeScriptSyntax'
$semantic = New-TestProcess ($offset + 6) $extension.pid 5 'TypeScriptSemantic'
$foreign = New-TestProcess $extension.pid 0 6
$staleChild = New-TestProcess ($offset + 7) $foreign.pid 4
$sampler = New-TestProcess $PID 0 0
$rootPath = Join-Path $outputPath 'synthetic-root.json'
$rolePath = Join-Path $outputPath 'synthetic-roles.json'
@{ pid = $root.pid; startedUtc = $root.startedUtc } | ConvertTo-Json -Compress | Set-Content -LiteralPath $rootPath

Assert-Prm ((Get-PrmRole 'Code.exe --type=gpu-process') -eq 'GpuProcess') 'GPU flag'
Assert-Prm ((Get-PrmRole 'Code.exe --type=renderer') -eq 'UnattributedRenderer') 'Unattributed renderer flag'
Assert-Prm ((Get-PrmRole 'Code.exe "C:\path\tsserver.js" --serverMode partialSemantic') -eq 'TypeScriptSyntax') 'Syntax server flag'
Assert-Prm ((Get-PrmRole 'Code.exe "C:\path\tsserver.js" --globalPlugins x') -eq 'TypeScriptSemantic') 'Default semantic server'
Assert-Prm ((Get-PrmRole 'Code.exe --type=utility --utility-sub-type=node.mojom.NodeService') -eq 'Unknown') 'Generic node utility is not an extension host'
Assert-Prm ((700MB / 1MB) -eq 700 -and (Get-PrmGuard 700MB) -eq 'low-memory' -and -not (Get-PrmGuard (700MB + 1))) 'MiB conversion and inclusive threshold'

$script:frame = 0
$script:systemReads = 0
$mainPath = Join-Path $outputPath 'synthetic.jsonl'
$signal = Join-Path $outputPath 'synthetic-guard.jsonl'
$exitCode = Invoke-PrmSampler -OutputPath $mainPath -RootPath $rootPath -RolePath $rolePath -SignalPath $signal `
    -IntervalMs 10 -DurationSec 6 -ReadAvailable {
        $script:systemReads++
        if ($script:systemReads -eq 8) { 700MB } else { 850MB }
    } -ReadTable {
        $script:frame++
        switch ($script:frame) {
            1 { $root, $extension, $renderer, $gpu, $syntax, $semantic, $sampler }
            2 {
                # A valid manual attribution appears after the first sample. It is read in frame 3.
                @(@{ pid = $renderer.pid; startedUtc = $renderer.startedUtc; role = 'WebviewRenderer' }) | ConvertTo-Json | Set-Content -LiteralPath $rolePath
                $root, $renderer, $syntax, $semantic, $foreign, $staleChild, $sampler
            }
            3 { $root, $renderer, $syntax, $semantic, $foreign, $staleChild, $sampler }
            4 { throw 'synthetic process provider error with C:\private\secret' }
        }
    } -ReadMemory {
        param($row)
        if ($script:frame -eq 3 -and $row.pid -eq $syntax.pid) { throw 'counter unavailable' }
        @{ workingSetBytes = 3MB; privateBytes = 2MB; cpuTotalMs = 1 }
    }
$records = @(Read-TestLog 'synthetic.jsonl')
$frames = @($records | Where-Object kind -EQ 'sample')
Assert-Prm ($exitCode -eq 2 -and $frames.Count -eq 4 -and $records[-1].reason -eq 'low-memory') 'End-of-sample safety cutoff'
Assert-Prm ($frames[-1].availableBytesAfterCollection -eq 700MB -and (Test-Path -LiteralPath $signal)) 'Safety signal output'
Assert-Prm (($frames.sequence -join ',') -eq '1,2,3,4' -and $frames[0].elapsedMs -lt $frames[3].elapsedMs) 'Sample sequence and monotonic time'
Assert-Prm ([datetimeoffset]$frames[0].timestampUtc -le [datetimeoffset]$frames[3].timestampUtc) 'UTC timestamps in order'
Assert-Prm ($frames[0].tree.members -eq 6 -and $frames[0].tree.workingSetSumBytes -eq 18MB -and $frames[0].tree.privateBytesSum -eq 12MB) 'Distinct per-process counters, excluding sampler'
Assert-Prm (($frames[0].processes | Where-Object pid -EQ $renderer.pid).role -eq 'Unknown') 'Unknown renderer role'
Assert-Prm (($frames[1].changes | Where-Object pid -EQ $extension.pid).type -eq 'pid-reused') 'PID reuse marker'
Assert-Prm (($frames[1].changes | Where-Object pid -EQ $gpu.pid).type -eq 'not-present') 'Missing process marker'
Assert-Prm (-not ($frames[1].processes | Where-Object pid -In @($foreign.pid, $staleChild.pid))) 'No reused PID or stale-parent admission'
Assert-Prm (($frames[2].changes | Where-Object pid -EQ $renderer.pid).type -eq 'role-changed') 'Identity-bound role change'
Assert-Prm (($frames[2].processes | Where-Object pid -EQ $renderer.pid).role -eq 'WebviewRenderer') 'Confirmed renderer role'
Assert-Prm ($frames[2].tree.workingSetCoverage -lt $frames[2].tree.members -and $frames[2].errors -contains 'process-counter-error') 'Missing counter coverage'
Assert-Prm ($frames[3].treeStatus -eq 'unavailable' -and $frames[3].changes.Count -eq 0 -and $frames[3].errors -contains 'process-table-error') 'Provider failure is not a process exit'
Assert-Prm (-not ((Get-Content -LiteralPath $mainPath -Raw) -match 'C:\\private|CommandLine')) 'Privacy allowlist'
Write-Output 'PASS synthetic topology, lifecycle, coverage, ordering and 700 MiB cutoff'

foreach ($case in @(@{ name = 'low'; code = 2; reason = 'low-memory' }, @{ name = 'missing'; code = 3; reason = 'available-bytes-unavailable' })) {
    $reader = if ($case.name -eq 'low') { { 699MB } } else { { throw 'unavailable counter' } }
    $file = Join-Path $outputPath ($case.name + '.jsonl')
    $status = Invoke-PrmSampler -OutputPath $file -IntervalMs 1 -DurationSec 2 -ReadAvailable $reader `
        -ReadTable { throw 'Must not read process table after failed preflight' } -ReadMemory { throw 'Must not read counters' }
    $capture = @(Read-TestLog ($case.name + '.jsonl'))
    Assert-Prm ($status -eq $case.code -and $capture[-1].reason -eq $case.reason -and $capture[1].treeStatus -eq 'not-sampled') 'Failed preflight stops before process sampling'
    try { $duplicate = New-PrmWriter $file; $duplicate.Dispose(); throw 'Output was overwritten' }
    catch [IO.IOException] { }
}
Write-Output 'PASS initial safety cutoff, unavailable-memory fail-closed and no overwrite'

$trace = Join-Path $outputPath 'synthetic-pipeline.jsonl'
@(
    (@{ event = 'payload.ready'; requestId = 'web-fixture'; wallTime = $frames[1].timestampUtc
        memory = @{ rss = 11MB; heapUsed = 3MB; heapTotal = 4MB; external = 5MB; arrayBuffers = 1MB }; secret = 'private-path' } | ConvertTo-Json -Compress),
    (@{ event = 'pipeline.canvas.twoAnimationFrames'; requestId = 'web-fixture'; wallTime = $frames[3].timestampUtc
        webview = @{ wallTime = $frames[2].timestampUtc } } | ConvertTo-Json -Compress),
    '{not-json'
) | Set-Content -LiteralPath $trace
& "$PSScriptRoot/join-memory-profile.ps1" -Samples $mainPath -Pipeline $trace -Out (Join-Path $outputPath 'synthetic-joined.jsonl')
$joined = @(Read-TestLog 'synthetic-joined.jsonl')
$events = @($joined | Where-Object kind -EQ 'event')
Assert-Prm ($events.Count -eq 2 -and $events[0].previousSample -eq 2 -and $events[0].nextSample -eq 2) 'Event joins to exact UTC sample'
Assert-Prm ($events[0].requestId -eq 'web-fixture' -and $events[0].nodeMemoryBytes.rss -eq 11MB -and $events[0].nodeMemoryBytes.arrayBuffers -eq 1MB) 'Request and byte counters are preserved separately'
Assert-Prm ($events[1].previousSample -eq 3 -and $events[1].forwardedTimestampUtc -eq $frames[3].timestampUtc) 'Webview event uses originating time, retains forwarding time'
Assert-Prm (($joined | Where-Object code -EQ 'invalid-jsonl').source -eq 'pipeline' -and ($joined | Where-Object code -EQ 'log-unavailable').Count -eq 2) 'Malformed and missing logs are explicit gaps'
Assert-Prm (-not ((Get-Content -LiteralPath (Join-Path $outputPath 'synthetic-joined.jsonl') -Raw) -match 'private-path')) 'Join strips unneeded payload'
Write-Output 'PASS event correlation and missing/malformed-log diagnostics'

if ($Live) {
    Initialize-PrmAvailableBytes
    if ([CogicPrm.Memory]::AvailableBytes() -lt 850MB) {
        Write-Output 'NOT_RUN live sampler: headroom for the isolated PowerShell process is too low'
        return
    }
    $helper = Start-Process -FilePath (Get-Command powershell.exe).Source -WindowStyle Hidden -PassThru `
        -ArgumentList @('-NoProfile', '-Command', '"Start-Sleep -Seconds 5"')
    $liveRoot = Join-Path $outputPath 'live-root.json'
    @{ pid = $helper.Id; startedUtc = $helper.StartTime.ToUniversalTime().ToString('o') } | ConvertTo-Json -Compress | Set-Content -LiteralPath $liveRoot
    $status = Invoke-PrmSampler -OutputPath (Join-Path $outputPath 'live.jsonl') -RootPath $liveRoot `
        -IntervalMs 1000 -DurationSec 8 -ReadAvailable { [CogicPrm.Memory]::AvailableBytes() } `
        -ReadTable ${function:Read-PrmProcessTable} -ReadMemory ${function:Read-PrmProcessMemory}
    $helper.Dispose()
    $real = @(Read-TestLog 'live.jsonl' | Where-Object kind -EQ 'sample')
    if ($status -ne 0) { Write-Output "NOT_RUN complete live sampler: guard exited $status"; return }
    $realProcesses = @($real | ForEach-Object { $_.processes })
    Assert-Prm ($realProcesses | Where-Object { $_.role -eq 'InstanceRoot' -and $_.workingSetBytes -gt 0 -and $_.privateBytes -gt 0 }) 'Live child counters'
    Assert-Prm ($realProcesses | Where-Object { $_.role -eq 'Sampler' -and $_.workingSetBytes -gt 0 -and $_.privateBytes -gt 0 }) 'Live sampler counters'
    Assert-Prm ($real | ForEach-Object { $_.changes } | Where-Object { $_.type -eq 'not-present' -and $_.role -eq 'InstanceRoot' }) 'Natural child exit observed'
    Write-Output 'PASS isolated PowerShell child: live counters, sampler overhead and natural exit'
}
