# Windows PowerShell 5.1+. Dot-source to test the sampler with injected readers.
[CmdletBinding()]
param(
    [string]$Out,
    [string]$RootFile,
    [string]$RoleMap,
    [string]$StopFile,
    [string]$SafetySignal,
    [ValidateRange(250, 60000)][int]$IntervalMilliseconds = 1000,
    [ValidateRange(1, 86400)][int]$DurationSeconds = 120
)

function ConvertTo-PrmUtc($Value) {
    ([datetimeoffset]$Value).UtcDateTime.ToString('o')
}

function Get-PrmIdentity($ProcId, $StartedUtc) {
    # CIM carries microseconds; Process.StartTime can additionally carry a 100 ns digit.
    '{0}@{1}' -f [int]$ProcId, (ConvertTo-PrmUtc $StartedUtc).Substring(0, 26)
}

function Get-PrmRole($Command) {
    if ($Command -match '(?:^|\s)--type=gpu-process(?:\s|$)') { return 'GpuProcess' }
    if ($Command -match '(?:^|\s)--type=extensionHost(?:\s|$)') { return 'ExtensionHost' }
    if ($Command -match '[/\\]tsserver\.js(?:"|\s|$)') {
        if ($Command -match '--serverMode(?:\s+|=)(?:partialSemantic|syntactic)(?:\s|$)') { return 'TypeScriptSyntax' }
        if ($Command -notmatch '--serverMode' -or $Command -match '--serverMode(?:\s+|=)(?:semantic|0)(?:\s|$)') { return 'TypeScriptSemantic' }
    }
    if ($Command -match '(?:^|\s)--type=renderer(?:\s|$)') { return 'UnattributedRenderer' }
    return 'Unknown'
}

function Read-PrmProcessTable([bool]$FullTable) {
    $query = @{
        ClassName = 'Win32_Process'
        Property = @('ProcessId', 'ParentProcessId', 'CreationDate', 'CommandLine')
        OperationTimeoutSec = 3
        ErrorAction = 'Stop'
    }
    if (-not $FullTable) { $query.Filter = "ProcessId=$PID" }
    foreach ($row in (Get-CimInstance @query)) {
        if (-not $row.CreationDate) { continue }
        [pscustomobject]@{
            pid = [int]$row.ProcessId
            parentPid = [int]$row.ParentProcessId
            startedUtc = ConvertTo-PrmUtc $row.CreationDate
            hint = Get-PrmRole $row.CommandLine
        }
    }
}

function Read-PrmProcessMemory($Row) {
    $process = [System.Diagnostics.Process]::GetProcessById($Row.pid)
    try {
        if ((Get-PrmIdentity $process.Id $process.StartTime) -ne (Get-PrmIdentity $Row.pid $Row.startedUtc)) {
            throw 'PID identity changed before reading counters'
        }
        $working = $process.WorkingSet64
        $private = $process.PrivateMemorySize64
        $cpu = $process.TotalProcessorTime.TotalMilliseconds
        if ($process.HasExited) { throw 'Process exited while reading counters' }
        @{ workingSetBytes = $working; privateBytes = $private; cpuTotalMs = $cpu }
    } finally {
        $process.Dispose()
    }
}

function Initialize-PrmAvailableBytes {
    if ('CogicPrm.Memory' -as [type]) { return }
    Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
namespace CogicPrm {
    public static class Memory {
        [StructLayout(LayoutKind.Sequential)]
        private struct Status {
            public uint Length, Load;
            public ulong TotalPhysical, AvailablePhysical, TotalPageFile, AvailablePageFile,
                         TotalVirtual, AvailableVirtual, AvailableExtendedVirtual;
        }
        [DllImport("kernel32.dll", SetLastError=true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool GlobalMemoryStatusEx(ref Status status);
        public static ulong AvailableBytes() {
            var status = new Status { Length = (uint)Marshal.SizeOf(typeof(Status)) };
            if (!GlobalMemoryStatusEx(ref status)) throw new Win32Exception();
            return status.AvailablePhysical;
        }
    }
}
'@
}

function Get-PrmTree($Table, [string]$RootKey, [hashtable]$Previous) {
    $byParent = @{}
    $index = @{}
    $members = @{}
    $queue = [System.Collections.Generic.Queue[object]]::new()
    foreach ($row in $Table) {
        $key = Get-PrmIdentity $row.pid $row.startedUtc
        $index[[int]$row.pid] = $key
        if (-not $byParent.ContainsKey([int]$row.parentPid)) {
            $byParent[[int]$row.parentPid] = [System.Collections.Generic.List[object]]::new()
        }
        $byParent[[int]$row.parentPid].Add($row)
        if ($key -eq $RootKey -or $Previous.ContainsKey($key)) {
            $members[$key] = $row
            $queue.Enqueue($row)
        }
    }
    while ($queue.Count) {
        $parent = $queue.Dequeue()
        foreach ($child in $byParent[[int]$parent.pid]) {
            # A stale parent PID can now refer to a younger, unrelated process.
            if ([datetimeoffset]$child.startedUtc -lt [datetimeoffset]$parent.startedUtc) { continue }
            $key = Get-PrmIdentity $child.pid $child.startedUtc
            if ($members.ContainsKey($key)) { continue }
            $members[$key] = $child
            $queue.Enqueue($child)
        }
    }
    @{ members = $members; index = $index }
}

function Get-PrmRoleMap([string]$Path) {
    $roles = @{}
    if (-not $Path -or -not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $roles }
    $valid = @('ExtensionHost', 'TypeScriptSyntax', 'TypeScriptSemantic', 'WebviewRenderer', 'GpuProcess')
    foreach ($entry in @(Get-Content -LiteralPath $Path -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop)) {
        if (-not $entry.startedUtc -or [int]$entry.pid -le 0 -or $entry.role -notin $valid) { throw 'Invalid role entry' }
        $key = Get-PrmIdentity $entry.pid $entry.startedUtc
        if ($roles.ContainsKey($key)) { throw 'Duplicate role entry' }
        $roles[$key] = $entry.role
    }
    return $roles
}

function New-PrmWriter([string]$Path) {
    $stream = [IO.File]::Open($Path, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::Read)
    $writer = [IO.StreamWriter]::new($stream, [Text.UTF8Encoding]::new($false))
    $writer.AutoFlush = $true
    return $writer
}

function Write-PrmRecord($Writer, $Record) {
    $Writer.WriteLine((ConvertTo-Json -InputObject $Record -Depth 8 -Compress))
}

function Get-PrmGuard($AvailableBytes) {
    if ($null -eq $AvailableBytes -or $AvailableBytes -lt 0) { return 'available-bytes-unavailable' }
    if ($AvailableBytes -le 700MB) { return 'low-memory' }
    return $null
}

function Invoke-PrmSampler {
    param(
        [string]$OutputPath, [string]$RootPath, [string]$RolePath, [string]$StopPath, [string]$SignalPath,
        [int]$IntervalMs, [int]$DurationSec,
        [scriptblock]$ReadAvailable, [scriptblock]$ReadTable, [scriptblock]$ReadMemory
    )
    $writer = New-PrmWriter $OutputPath
    $run = [Diagnostics.Stopwatch]::StartNew()
    $previous = @{}
    $rootKey = ''
    $sequence = 0
    $reason = 'duration'
    $exitCode = 0
    try {
        Write-PrmRecord $writer @{
            kind = 'run'; schema = 'cogic.memory.v1'; timestampUtc = [datetime]::UtcNow.ToString('o')
            intervalMs = $IntervalMs; safetyBytes = 700MB
        }
        while ($run.Elapsed.TotalSeconds -lt $DurationSec) {
            if ($StopPath -and (Test-Path -LiteralPath $StopPath)) { $reason = 'stop-file'; break }
            $sequence++
            $elapsed = $run.Elapsed.TotalMilliseconds
            $stamp = [datetime]::UtcNow.ToString('o')
            $processes = [System.Collections.Generic.List[object]]::new()
            $changes = [System.Collections.Generic.List[object]]::new()
            $errors = [System.Collections.Generic.List[string]]::new()
            $available = $null
            try { $available = & $ReadAvailable } catch { $errors.Add('system-counter-error') }
            $guard = Get-PrmGuard $available
            $endAvailable = $null
            $treeStatus = 'not-sampled'
            if (-not $guard) {
                if (-not $rootKey -and $RootPath -and (Test-Path -LiteralPath $RootPath -PathType Leaf)) {
                    try {
                        $rootSpec = Get-Content -LiteralPath $RootPath -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
                        if (-not $rootSpec.startedUtc -or [int]$rootSpec.pid -le 0 -or [int]$rootSpec.pid -eq $PID) { throw 'Invalid root identity' }
                        $rootKey = Get-PrmIdentity $rootSpec.pid $rootSpec.startedUtc
                    } catch { $errors.Add('root-identity-error') }
                }
                $roles = @{}
                try { $roles = Get-PrmRoleMap $RolePath } catch { $errors.Add('role-map-error') }
                $table = $null
                try {
                    $table = @(& $ReadTable ([bool]$rootKey))
                    if (-not $table.Count) { throw 'Empty process table' }
                } catch {
                    $errors.Add('process-table-error')
                    $table = $null
                    $treeStatus = 'unavailable'
                }
                if ($null -ne $table) {
                    $tree = Get-PrmTree $table $rootKey $previous
                    $treeStatus = if (-not $rootKey) { 'baseline' } elseif ($tree.members.ContainsKey($rootKey)) { 'root-present' }
                        elseif ($tree.members.Count) { 'root-missing-descendants-retained' } else { 'root-not-observed' }
                    $tracked = @{}
                    foreach ($key in $tree.members.Keys) { $tracked[$key] = $tree.members[$key] }
                    foreach ($self in @($table | Where-Object pid -EQ $PID)) {
                        $tracked[(Get-PrmIdentity $self.pid $self.startedUtc)] = $self
                    }
                    $current = @{}
                    foreach ($key in ($tracked.Keys | Sort-Object)) {
                        $row = $tracked[$key]
                        $role = 'Unknown'
                        $basis = 'unconfirmed'
                        if ($row.pid -eq $PID) { $role = 'Sampler'; $basis = 'self' }
                        elseif ($key -eq $rootKey) { $role = 'InstanceRoot'; $basis = 'root-identity' }
                        elseif ($roles.ContainsKey($key)) { $role = $roles[$key]; $basis = 'operator-verified-identity' }
                        elseif ($row.hint -in @('GpuProcess', 'ExtensionHost', 'TypeScriptSyntax', 'TypeScriptSemantic')) {
                            $role = $row.hint; $basis = 'command-signature'
                        } elseif ($row.hint -eq 'UnattributedRenderer') { $basis = 'renderer-unattributed' }
                        $counters = @{}
                        try { $counters = & $ReadMemory $row } catch { $errors.Add('process-counter-error') }
                        $record = @{
                            pid = $row.pid; parentPid = $row.parentPid; startedUtc = $row.startedUtc
                            role = $role; roleBasis = $basis; inInstanceTree = $role -ne 'Sampler'
                            timestampUtc = [datetime]::UtcNow.ToString('o')
                            workingSetBytes = $counters.workingSetBytes; privateBytes = $counters.privateBytes
                            cpuTotalMs = if ($role -eq 'Sampler') { $counters.cpuTotalMs } else { $null }
                        }
                        $processes.Add($record)
                        if ($role -eq 'Sampler') { continue }
                        $current[$key] = $record
                        if (-not $previous.ContainsKey($key)) {
                            $changes.Add(@{ type = 'observed'; pid = $row.pid; startedUtc = $row.startedUtc; role = $role })
                        } elseif ($previous[$key].role -ne $role) {
                            $changes.Add(@{ type = 'role-changed'; pid = $row.pid; startedUtc = $row.startedUtc; priorRole = $previous[$key].role; role = $role })
                        }
                    }
                    foreach ($key in $previous.Keys) {
                        if ($current.ContainsKey($key)) { continue }
                        $old = $previous[$key]
                        $type = if ($tree.index.ContainsKey([int]$old.pid)) { 'pid-reused' } else { 'not-present' }
                        $changes.Add(@{ type = $type; pid = $old.pid; startedUtc = $old.startedUtc; role = $old.role })
                    }
                    $previous = $current
                }
                try { $endAvailable = & $ReadAvailable } catch { $errors.Add('system-counter-error-end') }
                $guard = Get-PrmGuard $endAvailable
            }
            $members = @($processes | Where-Object inInstanceTree)
            $working = @($members | Where-Object { $null -ne $_.workingSetBytes })
            $private = @($members | Where-Object { $null -ne $_.privateBytes })
            Write-PrmRecord $writer @{
                kind = 'sample'; sequence = $sequence; timestampUtc = $stamp; elapsedMs = $elapsed
                collectionMs = $run.Elapsed.TotalMilliseconds - $elapsed
                availableBytes = $available; availableBytesAfterCollection = $endAvailable; treeStatus = $treeStatus
                processes = $processes.ToArray(); changes = $changes.ToArray(); errors = $errors.ToArray()
                tree = @{
                    members = $members.Count; workingSetCoverage = $working.Count; privateCoverage = $private.Count
                    workingSetSumBytes = if ($working.Count) { [long](($working | ForEach-Object { $_.workingSetBytes } | Measure-Object -Sum).Sum) } else { $null }
                    privateBytesSum = if ($private.Count) { [long](($private | ForEach-Object { $_.privateBytes } | Measure-Object -Sum).Sum) } else { $null }
                }
            }
            if ($guard) {
                $reason = $guard
                $exitCode = if ($guard -eq 'low-memory') { 2 } else { 3 }
                if ($SignalPath) {
                    try {
                        $signal = New-PrmWriter $SignalPath
                        try { Write-PrmRecord $signal @{ reason = $guard; timestampUtc = [datetime]::UtcNow.ToString('o'); sequence = $sequence } }
                        finally { $signal.Dispose() }
                    } catch { Write-PrmRecord $writer @{ kind = 'error'; sequence = $sequence; code = 'safety-signal-write-error' } }
                }
                break
            }
            $next = [math]::Min($DurationSec * 1000, $elapsed + $IntervalMs)
            $delay = [math]::Max(0, $next - $run.Elapsed.TotalMilliseconds)
            if ($delay -gt 0) { Start-Sleep -Milliseconds ([int]$delay) }
        }
        Write-PrmRecord $writer @{ kind = 'end'; timestampUtc = [datetime]::UtcNow.ToString('o'); elapsedMs = $run.Elapsed.TotalMilliseconds; samples = $sequence; reason = $reason }
    } finally {
        $writer.Dispose()
    }
    return $exitCode
}

if ($MyInvocation.InvocationName -ne '.') {
    if (-not $Out) { throw 'Use -Out with a new JSONL file path.' }
    Initialize-PrmAvailableBytes
    exit (Invoke-PrmSampler -OutputPath $Out -RootPath $RootFile -RolePath $RoleMap -StopPath $StopFile -SignalPath $SafetySignal `
        -IntervalMs $IntervalMilliseconds -DurationSec $DurationSeconds -ReadAvailable { [CogicPrm.Memory]::AvailableBytes() } `
        -ReadTable ${function:Read-PrmProcessTable} -ReadMemory ${function:Read-PrmProcessMemory})
}
