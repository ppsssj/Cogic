# Process an already-finished capture. Output contains only allowlisted event fields.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Samples,
    [Parameter(Mandatory = $true)][string]$Out,
    [string]$Pipeline,
    [string]$Webview,
    [string]$Observations
)

. "$PSScriptRoot/measure-memory.ps1" -Out $Out
$ErrorActionPreference = 'Stop'
$profileEvents = @('request.begin', 'workspace.ready', 'depth.begin', 'analyzer.program.created', 'depth.end',
    'payload.ready', 'postMessage.call', 'postMessage.resolved', 'postMessage.failed', 'pipeline.request.sent',
    'pipeline.result.received', 'pipeline.result.prepare', 'pipeline.state.queued', 'pipeline.canvas.commit',
    'pipeline.canvas.twoAnimationFrames', 'cache.lookup', 'request.cancelled', 'request.dropped',
    'request.failed', 'request.suppressed', 'pipeline.result.dropped')
$webviewEvents = @('analysisResult.received', 'analysisResult.applied.active.graph', 'analysisResult.applied.expand.merge')
$operatorEvents = @('baseline-start', 'workspace-opened', 'workspace-idle', 'generate-input', 'renderer-stable',
    'cancel-input', 'panel-closed', 'recovery-30s', 'recovery-60s')
$errors = [System.Collections.Generic.List[object]]::new()

function Read-PrmJsonl([string]$Path, [string]$Source) {
    if (-not $Path -or -not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        $errors.Add(@{ kind = 'gap'; source = $Source; code = 'log-unavailable' })
        return
    }
    $lineNumber = 0
    foreach ($line in [IO.File]::ReadLines((Resolve-Path -LiteralPath $Path).Path)) {
        $lineNumber++
        try {
            $item = ConvertFrom-Json -InputObject $line -ErrorAction Stop
            if ($null -eq $item -or $item -isnot [pscustomobject]) { throw 'Expected JSON object' }
            $item
        } catch { $errors.Add(@{ kind = 'gap'; source = $Source; code = 'invalid-jsonl'; line = $lineNumber }) }
    }
}

$rows = @(Read-PrmJsonl $Samples 'sampler')
$sampleRows = @($rows | Where-Object kind -EQ 'sample')
$end = @($rows | Where-Object kind -EQ 'end')
if (-not $end.Count) { $errors.Add(@{ kind = 'gap'; source = 'sampler'; code = 'end-record-missing' }) }
$sampleTimes = [System.Collections.Generic.List[datetimeoffset]]::new()
$validSamples = [System.Collections.Generic.List[object]]::new()
$priorSequence = 0
foreach ($row in $sampleRows) {
    try {
        if (-not $row.timestampUtc) { throw 'Missing timestamp' }
        $time = [datetimeoffset]$row.timestampUtc
        if ($sampleTimes.Count -and $time -lt $sampleTimes[$sampleTimes.Count - 1]) { throw 'Non-monotonic UTC' }
        if ($row.sequence -le $priorSequence) { throw 'Non-increasing sequence' }
    } catch {
        $errors.Add(@{ kind = 'gap'; source = 'sampler'; code = 'invalid-sample-order-or-timestamp' })
        continue
    }
    if ($row.sequence -ne $priorSequence + 1) { $errors.Add(@{ kind = 'gap'; source = 'sampler'; code = 'sample-sequence-gap' }) }
    $priorSequence = $row.sequence
    $sampleTimes.Add($time)
    $validSamples.Add($row)
}

$events = [System.Collections.Generic.List[object]]::new()
foreach ($inputLog in @(
    @{ path = $Pipeline; source = 'pipeline'; allowed = $profileEvents },
    @{ path = $Webview; source = 'webview'; allowed = $webviewEvents },
    @{ path = $Observations; source = 'operator'; allowed = $operatorEvents }
)) {
    foreach ($raw in @(Read-PrmJsonl $inputLog.path $inputLog.source)) {
        if ($raw.event -notin $inputLog.allowed) { continue }
        $rawTime = switch ($inputLog.source) {
            'pipeline' { if ($raw.webview.wallTime) { $raw.webview.wallTime } else { $raw.wallTime } }
            'webview' { $raw.at }
            'operator' { $raw.timestampUtc }
        }
        try {
            if (-not $rawTime) { throw 'Missing timestamp' }
            $eventTime = [datetimeoffset]$rawTime
        } catch {
            $errors.Add(@{ kind = 'gap'; source = $inputLog.source; code = 'invalid-event-timestamp' })
            continue
        }
        $request = if ($inputLog.source -eq 'webview') { $raw.detail.requestId } else { $raw.requestId }
        if ($request -and $request -notmatch '^(?:web|active|expand|selection)-[a-zA-Z0-9-]{1,100}$') {
            $errors.Add(@{ kind = 'gap'; source = $inputLog.source; code = 'request-id-omitted' })
            $request = $null
        }
        if (-not $request -and $inputLog.source -ne 'operator') {
            $errors.Add(@{ kind = 'gap'; source = $inputLog.source; code = 'request-id-missing' })
        }
        $event = @{
            kind = 'event'; source = $inputLog.source; event = $raw.event
            timestampUtc = $eventTime.UtcDateTime.ToString('o'); requestId = $request
        }
        if ($inputLog.source -eq 'pipeline' -and $raw.webview.wallTime -and $raw.wallTime) {
            try { $event.forwardedTimestampUtc = ConvertTo-PrmUtc $raw.wallTime }
            catch { $errors.Add(@{ kind = 'gap'; source = 'pipeline'; code = 'invalid-forwarded-timestamp' }) }
        }
        if ($raw.event -eq 'cache.lookup' -and $raw.result -in @('hit', 'miss', 'disabled')) { $event.cacheResult = $raw.result }
        if ($raw.event -eq 'postMessage.resolved' -and $raw.delivered -is [bool]) { $event.delivered = $raw.delivered }
        if ($raw.event -eq 'payload.ready') {
            $event.nodeMemoryBytes = @{}
            foreach ($key in @('rss', 'heapUsed', 'heapTotal', 'external', 'arrayBuffers')) {
                $value = $raw.memory.$key
                if ($value -is [ValueType] -and $value -isnot [bool] -and $value -ge 0) { $event.nodeMemoryBytes[$key] = [long]$value }
            }
        }
        $events.Add([pscustomobject]@{ time = $eventTime; output = $event })
    }
}

$writer = New-PrmWriter $Out
try {
    $i = 0
    foreach ($entry in ($events | Sort-Object time)) {
        while ($i -lt $sampleTimes.Count -and $sampleTimes[$i] -lt $entry.time) { $i++ }
        $left = if ($i -lt $sampleTimes.Count -and $sampleTimes[$i] -eq $entry.time) { $i } else { $i - 1 }
        $entry.output.previousSample = if ($left -ge 0) { $validSamples[$left].sequence } else { $null }
        $entry.output.nextSample = if ($i -lt $sampleTimes.Count) { $validSamples[$i].sequence } else { $null }
        $entry.output.msSincePreviousSample = if ($left -ge 0) { ($entry.time - $sampleTimes[$left]).TotalMilliseconds } else { $null }
        $entry.output.msToNextSample = if ($i -lt $sampleTimes.Count) { ($sampleTimes[$i] - $entry.time).TotalMilliseconds } else { $null }
        Write-PrmRecord $writer $entry.output
    }
    foreach ($gap in $errors) { Write-PrmRecord $writer $gap }
} finally { $writer.Dispose() }
