param([Parameter(Mandatory)][string]$Trial,[string[]]$Keys=@(),[int]$Delay=850)
$ErrorActionPreference='Stop'
if($Trial -notmatch '^blueline-[a-f0-9]{32}$'){throw 'Unknown trial'}
$w=Join-Path $PSScriptRoot "trials/$Trial"
$session=Get-Content "$w/session.json"|ConvertFrom-Json
if($session.pipe -ne $Trial -or (Get-Process -Id $session.pid).Path -ne "$w\rc15\kyty_emulator.exe"){throw 'Trial inactive'}
$client=[IO.Pipes.NamedPipeClientStream]::new('.',$Trial,[IO.Pipes.PipeDirection]::InOut)
try {
 $client.Connect(2500)
 $writer=[IO.StreamWriter]::new($client,[Text.UTF8Encoding]::new($false))
 $writer.AutoFlush=$true
 $writer.NewLine="`n"
 $reader=[IO.StreamReader]::new($client)
 function Invoke-TrialCommand([string]$Command) {
  $writer.WriteLine($Command)
  $line=$reader.ReadLineAsync()
  if(!$line.Wait(6000)){throw 'Trial timed out'}
  if($line.Result -notmatch '^(ok|pong)'){throw $line.Result}
  $line.Result
 }
 Invoke-TrialCommand 'ping'
 foreach($k in $Keys){
  if($k -notin 'up','down','left','right','cross','circle','options','square','triangle','l1','r1','touchpad'){throw 'Unknown key'}
  Invoke-TrialCommand "tap $k 110"
  Start-Sleep -Milliseconds $Delay
 }

} finally {$client.Dispose()}
