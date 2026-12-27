# One long-lived PowerShell that runs Dhruv's laptop commands. Input: one base64 JSON per line.
# Scripts come only from Dhruv's own files. Anything a person or an AI said arrives in $a, as data.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$out = [Console]::OpenStandardOutput()
$in = New-Object IO.StreamReader([Console]::OpenStandardInput())
function Send-Reply($o) {
  $j = ConvertTo-Json $o -Compress -Depth 6
  $b = [Text.Encoding]::ASCII.GetBytes([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($j)) + "`n")
  $out.Write($b, 0, $b.Length); $out.Flush()
}
while ($null -ne ($line = $in.ReadLine())) {
  $id = 0
  try {
    $m = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line)) | ConvertFrom-Json
    $id = $m.id
    $r = @(& ([scriptblock]::Create("param(`$a)`n" + $m.script)) $m.args)
    Send-Reply @{ id = $id; ok = $true; out = $r }
  } catch { Send-Reply @{ id = $id; ok = $false; error = "$($_.Exception.Message)" } }
}
