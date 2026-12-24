param([Parameter(Mandatory)][string]$Trial,[string[]]$Keys=@(),[int]$Delay=850)
$ErrorActionPreference='Stop'
. "$PSScriptRoot/session.ps1"
if($Trial -notmatch '^blueline-[a-f0-9]{32}$'){throw 'Unknown trial'}
$w=Join-Path $PSScriptRoot "../trials/$Trial"
$session=Get-Content "$w/session.json"|ConvertFrom-Json
 $p=Resolve-TrialProcess $Trial
$client=[IO.Pipes.NamedPipeClientStream]::new('.',$Trial,[IO.Pipes.PipeDirection]::InOut)
try {
 $client.Connect(2500)
 if(!('BluePipe' -as [type])){Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public static class BluePipe{[DllImport("kernel32.dll")]public static extern bool GetNamedPipeServerProcessId(IntPtr pipe,out uint pid);}'}
 [uint32]$server=0
 if(![BluePipe]::GetNamedPipeServerProcessId($client.SafePipeHandle.DangerousGetHandle(),[ref]$server) -or $server -ne $p.Id){throw 'SESSION_INVALID'}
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
  if($p.HasExited){throw "SESSION_LOST"}
  if($k -notin 'up','down','left','right','cross','circle','options','square','triangle','l1','r1','touchpad'){throw 'Unknown key'}
  Invoke-TrialCommand "tap $k 110"
  Start-Sleep -Milliseconds $Delay
 }

} finally {$client.Dispose()}
