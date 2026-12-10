module Extract
#lang-pulse
open Pulse.Lib.Pervasives
module U32 = FStar.UInt32

fn add1 (x: U32.t)
  requires pure (U32.v x < 100)
  returns r: U32.t
  ensures pure (U32.v r == U32.v x + 1)
{
  U32.add x 1ul
}
