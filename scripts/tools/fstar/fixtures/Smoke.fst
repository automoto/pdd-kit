module Smoke
#lang-pulse
open Pulse.Lib.Pervasives

fn incr (r: ref int)
  requires pts_to r 'v
  ensures pts_to r ('v + 1)
{
  let x = !r;
  r := x + 1;
}
