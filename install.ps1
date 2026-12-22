#requires -Version 7
<#
Installs cedalion into a Claude Code configuration and selects its theme.

  ./install.ps1                               # the active one (CLAUDE_CONFIG_DIR or ~/.claude)
  ./install.ps1 -Config "$HOME\.claude-other"
  ./install.ps1 -Language es                  # interface in Spanish
  ./install.ps1 -NoTheme                      # leave the current theme alone
#>
param(
  [string]$Config = $(if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME '.claude' }),
  [ValidateSet('en', 'es')][string]$Language,
  [switch]$NoTheme
)
$ErrorActionPreference = 'Stop'

if (-not (Test-Path $Config)) { throw "Configuration not found: $Config" }
$target = Join-Path $Config 'skills/cedalion'

# An unreadable settings file stops the script here, before anything is written.
$path = Join-Path $Config 'settings.json'
$settings = if (Test-Path $path) { Get-Content $path -Raw | ConvertFrom-Json -AsHashtable } else { [ordered]@{} }

New-Item -ItemType Directory -Force (Join-Path $target '.claude-plugin') | Out-Null
Copy-Item (Join-Path $PSScriptRoot '.claude-plugin/plugin.json') (Join-Path $target '.claude-plugin') -Force
foreach ($folder in 'hooks', 'themes', 'types') {
  Copy-Item (Join-Path $PSScriptRoot $folder) $target -Recurse -Force
}

if (-not $NoTheme) { $settings['theme'] = 'custom:cedalion:cedalion' }
if ($Language) {
  if (-not $settings['pluginConfigs']) { $settings['pluginConfigs'] = @{} }
  $settings['pluginConfigs']['cedalion@skills-dir'] = @{ options = @{ language = $Language } }
}
if ($Language -or -not $NoTheme) {
  if (Test-Path $path) { Copy-Item $path "$path.before-cedalion" -Force }
  $settings | ConvertTo-Json -Depth 50 | Set-Content $path
}

$version = (Get-Content (Join-Path $target '.claude-plugin/plugin.json') -Raw | ConvertFrom-Json).version
Write-Output "cedalion $version installed in $Config. Open a new session to see it."
