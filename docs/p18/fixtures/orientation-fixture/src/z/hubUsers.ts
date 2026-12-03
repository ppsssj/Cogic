// Case high-degree hub: hub is called by six users and calls six leaves; long vs short edges mixed.
import { hub } from "../m/hub";
export function hubUser() { return u1() + u2() + u3(); }
export function u1() { return hub(1); }
export function u2() { return hub(2); }
export function u3() { return hub(3); }
export function u4() { return hub(4); }
export function u5() { return hub(5); }
export function u6() { return hub(6); }
