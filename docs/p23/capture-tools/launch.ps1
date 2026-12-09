param([string]$Workspace)
$S='C:\Users\SCH\AppData\Local\Temp\claude\s\386483576929\scratchpad'
$env:COGIC_E2E_OBSERVABILITY='1'
Start-Process -FilePath 'C:\Users\SCH\AppData\Local\Programs\Microsoft VS Code\Code.exe' -ArgumentList @($Workspace,'--extensionDevelopmentPath=C:\dev\p13\p21a-stability',"--user-data-dir=$S\ud","--extensions-dir=$S\ext",'--disable-workspace-trust','--disable-extension=vscode.typescript-language-features','--skip-welcome','--skip-release-notes','--disable-updates','--new-window','--remote-debugging-port=9334')
Start-Sleep 14
Add-Type @"
using System; using System.Runtime.InteropServices;
public class W { [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h,int c); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p); public struct POINT{public int X;public int Y;} }
"@
$w = Get-Process Code | Where-Object { $_.MainWindowTitle -like '*Extension Development Host*' } | Select-Object -First 1
[W]::ShowWindow($w.MainWindowHandle,3) | Out-Null; [W]::SetForegroundWindow($w.MainWindowHandle) | Out-Null
"launched: $($w.MainWindowTitle)"
