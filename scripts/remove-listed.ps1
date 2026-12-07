# 承認した一覧に載ったファイルだけを消す。対象を集め直さない。
#
# 使い方（2 段。1 段目と 2 段目は別のターンで行い、間でユーザーの承認を取る）:
#   1. 確認: powershell -File remove-listed.ps1 -List <一覧ファイル>
#      一覧（1 行に 1 つのフルパス）の中身・数・指紋（SHA256）を表示するだけで、何も消さない
#   2. 実行: powershell -File remove-listed.ps1 -List <一覧ファイル> -Execute -ExpectHash <1 段目の指紋>
#      指紋が一致したときだけ、一覧のファイルを 1 つずつ消す
#
# 次のどれかに当たれば、1 つも消さずに止まる（終了コード 1）:
#   - 指紋が 1 段目と違う（一覧が書き換わった）
#   - 空行・相対パス・ワイルドカード（* ?）を含む行がある
#   - 載っているものがフォルダ・ジャンクション、または存在しない
#   - 同じパスが 2 回載っている
param(
  [Parameter(Mandatory = $true)][string]$List,
  [switch]$Execute,
  [string]$ExpectHash
)
$ErrorActionPreference = 'Stop'

function Stop-WithMessage([string]$msg) {
  Write-Output "STOPPED（何も消していない）: $msg"
  exit 1
}

if (-not (Test-Path -LiteralPath $List -PathType Leaf)) { Stop-WithMessage "一覧ファイルが無い: $List" }
$bytes = [System.IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $List).Path)
$hash = ([System.BitConverter]::ToString([System.Security.Cryptography.SHA256]::Create().ComputeHash($bytes))).Replace('-', '')
# 一覧が BOM 付きで保存されていても、先頭のパスに BOM が混ざらないように外して読む（指紋はファイルのバイトそのもので取る）
$text = [System.Text.Encoding]::UTF8.GetString($bytes).TrimStart([char]0xFEFF)
$lines = @($text -split "`r?`n" | Where-Object { $_ -ne '' })

$problems = @()
$seen = @{}
foreach ($p in $lines) {
  if ($p -match '[\*\?]') { $problems += "ワイルドカードを含む: $p"; continue }
  if (-not [System.IO.Path]::IsPathRooted($p)) { $problems += "フルパスではない: $p"; continue }
  if ($seen.ContainsKey($p.ToLowerInvariant())) { $problems += "2 回載っている: $p"; continue }
  $seen[$p.ToLowerInvariant()] = $true
  if (-not (Test-Path -LiteralPath $p)) { $problems += "存在しない: $p"; continue }
  $item = Get-Item -LiteralPath $p -Force
  if ($item.PSIsContainer -or ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) { $problems += "ファイルではない（フォルダ・ジャンクション）: $p"; continue }
}

Write-Output "一覧: $List"
Write-Output "数: $($lines.Count)"
Write-Output "指紋: $hash"
$lines | ForEach-Object { Write-Output "  $_" }
if ($problems.Count -gt 0) {
  $problems | ForEach-Object { Write-Output "  問題: $_" }
  Stop-WithMessage "一覧に問題がある（$($problems.Count) 件）"
}

if (-not $Execute) {
  Write-Output "確認だけ。消すには、承認を取ってから同じ -List に -Execute -ExpectHash $hash を足して呼ぶ"
  exit 0
}
if ($ExpectHash -ne $hash) { Stop-WithMessage "指紋が違う（承認した一覧: $ExpectHash / いまの一覧: $hash）" }

$removed = 0
foreach ($p in $lines) {
  Remove-Item -LiteralPath $p -Force -Confirm:$false
  $removed++
  Write-Output "REMOVED: $p"
}
Write-Output "消した数: $removed（一覧の数: $($lines.Count)）"
