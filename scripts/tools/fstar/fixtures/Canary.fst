module Canary
#lang-pulse
open Pulse.Lib.Pervasives

fn bad (_: unit)
  requires emp
  ensures pure False
{
  ()
}
