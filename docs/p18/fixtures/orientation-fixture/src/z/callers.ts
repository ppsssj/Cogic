import { core } from "../a/core";
import { sink } from "../a/only";
import { bal } from "../a/balanced";
export function c1() { return core(1); }
export function c2() { return core(2); }
export function c3() { return core(3) + sink(3); }
export function c4() { return core(4) + bal(); }
export function c5() { return core(5) + sink(5); }
