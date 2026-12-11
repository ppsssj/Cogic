$S='<SCRATCH>'
$env:COGIC_E2E_OBSERVABILITY='1'
Start-Process -FilePath '<VSCODE_DIR>\Microsoft VS Code\Code.exe' -ArgumentList @('<WS>',"--user-data-dir=$S\ud","--extensions-dir=$S\ext",'--disable-workspace-trust','--disable-extension=vscode.typescript-language-features','--skip-welcome','--skip-release-notes','--disable-updates','--new-window','--remote-debugging-port=9334')
Start-Sleep 16
Add-Type @"
using System; using System.Runtime.InteropServices;
public class W { [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h,int c); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); }
"@
$w = Get-Process Code | Where-Object { $_.MainWindowTitle -like '*demo-workspace*' } | Select-Object -First 1
[W]::ShowWindow($w.MainWindowHandle,3) | Out-Null; [W]::SetForegroundWindow($w.MainWindowHandle) | Out-Null
"launched: $($w.MainWindowTitle)"
