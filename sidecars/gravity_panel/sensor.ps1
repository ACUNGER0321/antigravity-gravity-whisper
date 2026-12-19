# Lightweight Windows foreground window & SMTC media sensor for Gravity Whisper
# Outputs one UTF-8 NDJSON line per tick to stdout. Zero external dependencies.
param(
    [int]$IntervalMs = 3000,
    [switch]$Once
)

$ErrorActionPreference = 'SilentlyContinue'
try {
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [Console]::OutputEncoding = $utf8NoBom
    $OutputEncoding = $utf8NoBom
} catch {}

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class GwWin32 {
    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll", SetLastError = true)]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    public static string GetTitle(IntPtr hWnd) {
        if (hWnd == IntPtr.Zero) return "";
        var sb = new StringBuilder(512);
        int len = GetWindowText(hWnd, sb, sb.Capacity);
        return len > 0 ? sb.ToString() : "";
    }
}
"@ -ErrorAction SilentlyContinue

# Optional WinRT SMTC media reader (gracefully degrades to $null if unavailable)
$script:SmtcReady = $false
try {
    [void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
    [void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionPlaybackStatus, Windows.Media.Control, ContentType = WindowsRuntime]
    Add-Type -AssemblyName System.Runtime.WindowsRuntime -ErrorAction SilentlyContinue
    $script:AsTaskMethod = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    } | Select-Object -First 1)
    if ($script:AsTaskMethod) {
        $script:SmtcReady = $true
    }
} catch {
    $script:SmtcReady = $false
}

function Await-WinRt($op, $resultType) {
    $generic = $script:AsTaskMethod.MakeGenericMethod($resultType)
    $task = $generic.Invoke($null, @($op))
    if ($task.Wait(1500)) {
        return $task.Result
    }
    return $null
}

function Get-CurrentMedia {
    if (-not $script:SmtcReady) { return $null }
    try {
        $mgrOp = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()
        $mgr = Await-WinRt $mgrOp ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
        if (-not $mgr) { return $null }
        $session = $mgr.GetCurrentSession()
        if (-not $session) { return $null }
        $pb = $session.GetPlaybackInfo()
        $status = if ($pb) { [string]$pb.PlaybackStatus } else { "" }
        $propsOp = $session.TryGetMediaPropertiesAsync()
        $props = Await-WinRt $propsOp ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
        if (-not $props) { return $null }
        $title = [string]$props.Title
        $artist = [string]$props.Artist
        if ([string]::IsNullOrWhiteSpace($title)) { return $null }
        return @{
            title = $title.Trim()
            artist = $artist.Trim()
            status = $status
            app = [string]$session.SourceAppUserModelId
        }
    } catch {
        return $null
    }
}

$tick = 0
$lastMedia = $null
while ($true) {
    $hwnd = [GwWin32]::GetForegroundWindow()
    $procId = [uint32]0
    if ($hwnd -ne [IntPtr]::Zero) {
        [void][GwWin32]::GetWindowThreadProcessId($hwnd, [ref]$procId)
    }
    $procName = ""
    if ($procId -gt 0) {
        try {
            $p = [System.Diagnostics.Process]::GetProcessById([int]$procId)
            $procName = [string]$p.ProcessName
        } catch {}
    }
    $title = [GwWin32]::GetTitle($hwnd)
    $isAg = ($procName -ieq "Antigravity")

    # Poll SMTC every 4 ticks (~12s) or on Once
    if ($Once -or ($tick % 4 -eq 0)) {
        $lastMedia = Get-CurrentMedia
    }

    $payload = @{
        ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        proc = $procName
        title = $title
        isAg = $isAg
        media = $lastMedia
    } | ConvertTo-Json -Compress -Depth 4

    [Console]::Out.WriteLine($payload)
    [Console]::Out.Flush()

    if ($Once) { break }
    $tick++
    Start-Sleep -Milliseconds $IntervalMs
}
