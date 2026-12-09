module Counter
#lang-pulse

open Pulse.Lib.Pervasives

fn incr (r:ref int)
requires pts_to r 'v
ensures pts_to r ('v + 1)
{
  let v = !r;
  r := v + 1;
}

fn swap (r0 r1:ref int)
requires pts_to r0 'v0
requires pts_to r1 'v1
ensures pts_to r0 'v1
ensures pts_to r1 'v0
{
  let v0 = !r0;
  let v1 = !r1;
  r0 := v1;
  r1 := v0;
}
