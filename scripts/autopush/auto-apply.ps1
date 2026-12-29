# Auto-apply patches that Claude drops into _pending\, then push.
#
# Runs every few minutes from Windows Task Scheduler (see install.ps1).
# For each _pending\*.patch, in name order:
#   git am  ->  npx tsc --noEmit  ->  keep it, or roll back and move it to _failed\
# Then pushes everything that passed, pushes one empty "Neon cold start" retry
# commit, and moves those patches to _applied\<date>\.
#
# Patches in _review\ are never touched. Move one into _pending\ to approve it.
#
# Never touches your own work: it skips the run (and writes _pending\BLOCKED.txt)
# if you're not on main, have uncommitted changes to tracked files, or have
# local commits that aren't pushed yet.
#
# Log: scripts\autopush\auto-apply.log (Claude reads it from the sandbox).

$ErrorActionPreference = 'Continue'
$Repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $Repo

$Pending  = Join-Path $Repo '_pending'
$Applied  = Join-Path $Repo '_applied'
$Failed   = Join-Path $Repo '_failed'
$Blocked  = Join-Path $Pending 'BLOCKED.txt'
$LogFile  = Join-Path $PSScriptRoot 'auto-apply.log'
$LockFile = Join-Path $PSScriptRoot 'auto-apply.running'
$StateFile = Join-Path $PSScriptRoot 'auto-apply.state'

function Log([string]$msg) {
  $line = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $msg
  Add-Content -Path $LogFile -Value $line -Encoding UTF8
}

# Nothing a child process does may wait for input: no pager, no credential prompt,
# no npm "ok to proceed?" question. Any of those would hang a hidden run forever.
$env:GIT_PAGER = 'cat'
$env:GIT_TERMINAL_PROMPT = '0'
$env:CI = '1'
$env:npm_config_yes = 'true'

# Runs a program with stdin closed, output captured, and a time limit (the whole
# process tree is killed if it runs over). The first version piped npx.cmd's output
# through PowerShell and hung on the TypeScript check from a hidden window.
$script:Out = ''
function Run([string]$exe, [string[]]$argv, [int]$timeoutSec = 300) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $exe
  $psi.Arguments = (($argv | ForEach-Object { if ($_ -match '[\s"]') { '"' + ($_ -replace '"', '\"') + '"' } else { $_ } }) -join ' ')
  $psi.WorkingDirectory = $Repo
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardInput = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $p = [System.Diagnostics.Process]::Start($psi)
  $p.StandardInput.Close()
  $o = $p.StandardOutput.ReadToEndAsync()
  $e = $p.StandardError.ReadToEndAsync()
  if (-not $p.WaitForExit($timeoutSec * 1000)) {
    & taskkill.exe /T /F /PID $p.Id 2>&1 | Out-Null
    $script:Out = "$exe timed out after $timeoutSec s"
    return $false
  }
  $p.WaitForExit()
  # On success keep stdout only (callers parse it: branch name, commit counts);
  # on failure include stderr too, since that's where the reason usually is.
  if ($p.ExitCode -eq 0) { $script:Out = $o.Result.Trim(); return $true }
  $script:Out = ($o.Result + "`r`n" + $e.Result).Trim()
  return $false
}

# Named G, not Git: PowerShell names are case-insensitive and functions win over
# programs, so a function called Git would call itself instead of git.exe.
function G([string[]]$argv) { return (Run 'git.exe' $argv) }

function Block([string]$why) {
  Log "BLOCKED: $why"
  Set-Content -Path $Blocked -Encoding UTF8 -Value @(
    "Auto-apply is paused: $why",
    "Fix that, then delete this file (or just wait: it re-checks every few minutes).",
    "Written $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')."
  )
}

function MoveTo([System.IO.FileInfo]$patch, [string]$dir, [string]$note) {
  New-Item -ItemType Directory -Path $dir -Force | Out-Null
  Move-Item -Path $patch.FullName -Destination (Join-Path $dir $patch.Name) -Force
  if ($note) { Set-Content -Path (Join-Path $dir ($patch.Name + '.log')) -Value $note -Encoding UTF8 }
}

$patches = @(Get-ChildItem -Path $Pending -Filter '*.patch' -File -ErrorAction SilentlyContinue | Sort-Object Name)
if ($patches.Count -eq 0) { exit 0 }

# One run at a time (a lock older than 30 min is from a crashed run).
if (Test-Path $LockFile) {
  if (((Get-Date) - (Get-Item $LockFile).LastWriteTime).TotalMinutes -lt 30) { exit 0 }
  Remove-Item $LockFile -Force
}
New-Item -ItemType File -Path $LockFile -Force | Out-Null

try {
  Log "---- $($patches.Count) patch(es) waiting"

  # Leftovers from crashed git processes.
  if (-not (Get-Process git -ErrorAction SilentlyContinue)) {
    Get-ChildItem -Path (Join-Path $Repo '.git') -Filter '*.lock' -File -ErrorAction SilentlyContinue |
      ForEach-Object { Remove-Item $_.FullName -Force; Log "removed stale $($_.Name)" }
  }
  if (Test-Path (Join-Path $Repo '.git\rebase-apply')) {
    G @('am', '--abort') | Out-Null
    Log 'aborted a leftover git am session'
  }

  # A previous run died mid-way (killed, PC shut down)? It may have left patches applied
  # locally but not pushed. Roll back to where it started so this run starts clean.
  if (Test-Path $StateFile) {
    $prev = (Get-Content $StateFile -Raw).Trim()
    G @('fetch', 'origin', 'main') | Out-Null
    G @('rev-parse', 'origin/main') | Out-Null
    $remote = $script:Out.Trim()
    if ($prev -and $remote -eq $prev -and (G @('merge-base', '--is-ancestor', $prev, 'HEAD'))) {
      G @('reset', '--hard', $prev) | Out-Null
      Log "recovered from an interrupted run: reset to $prev"
    }
    Remove-Item $StateFile -Force
  }

  G @('rev-parse', '--abbrev-ref', 'HEAD') | Out-Null
  $branch = $script:Out.Trim()
  if ($branch -ne 'main') { Block "you're on branch '$branch', not main"; exit 0 }

  G @('status', '--porcelain', '--untracked-files=no') | Out-Null
  if ($script:Out.Trim()) { Block "uncommitted changes to tracked files:`r`n$($script:Out)"; exit 0 }

  if (-not (G @('fetch', 'origin', 'main'))) { Log "fetch failed, will retry: $($script:Out)"; exit 0 }
  G @('rev-list', '--count', 'origin/main..HEAD') | Out-Null
  if ([int]$script:Out.Trim() -gt 0) { Block "you have $($script:Out.Trim()) local commit(s) not on GitHub yet; push or drop them"; exit 0 }
  if (-not (G @('merge', '--ff-only', 'origin/main'))) { Block "couldn't fast-forward to origin/main: $($script:Out)"; exit 0 }

  if (Test-Path $Blocked) { Remove-Item $Blocked -Force }
  if (-not (Test-Path (Join-Path $Repo 'node_modules'))) {
    Log 'node_modules missing, running npm install'
    if (-not (Run 'cmd.exe' @('/c', 'npm', 'install') 900)) { Block "npm install failed: $($script:Out)"; exit 0 }
  }

  G @('rev-parse', 'HEAD') | Out-Null
  $start = $script:Out.Trim()
  Set-Content -Path $StateFile -Value $start -Encoding ASCII
  $ok = @()

  foreach ($p in $patches) {
    G @('rev-parse', 'HEAD') | Out-Null
    $before = $script:Out.Trim()

    # Already on main (e.g. applied by hand)? File it as applied, don't fail it.
    if (G @('apply', '--check', '--reverse', $p.FullName)) {
      MoveTo $p (Join-Path $Applied (Get-Date -Format 'yyyy-MM-dd')) 'already on main when auto-apply saw it'
      Log "already applied, filed: $($p.Name)"
      continue
    }

    if (-not (G @('am', '--keep-cr', '--3way', $p.FullName))) {
      $why = $script:Out
      G @('am', '--abort') | Out-Null
      G @('reset', '--hard', $before) | Out-Null
      MoveTo $p $Failed "git am failed:`r`n$why"
      Log "FAILED (doesn't apply): $($p.Name)"
      continue
    }

    G @('diff', '--name-only', $before, 'HEAD') | Out-Null
    if ($script:Out -match '(^|\n)package(-lock)?\.json') { Run 'cmd.exe' @('/c', 'npm', 'install') 900 | Out-Null }

    if (-not (Run 'node.exe' @('node_modules\typescript\bin\tsc', '--noEmit') 600)) {
      $why = $script:Out
      G @('reset', '--hard', $before) | Out-Null
      MoveTo $p $Failed "npx tsc --noEmit failed:`r`n$why"
      Log "FAILED (TypeScript errors): $($p.Name)"
      continue
    }

    G @('log', '-1', '--format=%h %s') | Out-Null
    Log "applied: $($p.Name) -> $($script:Out.Trim())"
    $ok += $p
  }

  if ($ok.Count -eq 0) { Log 'nothing passed, nothing pushed'; exit 0 }

  if (-not (G @('push', 'origin', 'main'))) {
    $why = $script:Out
    G @('reset', '--hard', $start) | Out-Null
    Log "PUSH FAILED, rolled back; patches stay in _pending for the next run: $why"
    exit 0
  }
  Log "pushed $($ok.Count) patch(es)"

  # Neon cold-start retry (see CLAUDE.md).
  G @('commit', '--allow-empty', '-m', 'chore: retrigger deploy (Neon cold start)') | Out-Null
  if (G @('push', 'origin', 'main')) { Log 'pushed Neon retry commit' }
  else { G @('reset', '--hard', 'HEAD~1') | Out-Null; Log "retry commit push failed (harmless): $($script:Out)" }

  $day = Join-Path $Applied (Get-Date -Format 'yyyy-MM-dd')
  foreach ($p in $ok) { MoveTo $p $day $null }
}
catch {
  Log "ERROR: $($_.Exception.Message)"
}
finally {
  Remove-Item $StateFile -Force -ErrorAction SilentlyContinue
  Remove-Item $LockFile -Force -ErrorAction SilentlyContinue
}
