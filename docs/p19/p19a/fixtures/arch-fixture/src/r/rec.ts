// self-recursion (fact) and mutual recursion inside one file (even / odd)
export function fact(n: number): number { return n <= 1 ? 1 : n * fact(n - 1); }
export function even(n: number): boolean { return n === 0 ? true : odd(n - 1); }
function odd(n: number): boolean { return n === 0 ? false : even(n - 1); }
