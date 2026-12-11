import { snap } from "./probe.js";

export function entry() {
  direct();
  multi(true);
  dispatch("h1");
  viaCallback();
}

function direct() {
  snap("C1-direct");
}

function multi(flag) {
  if (flag) {
    left();
  } else {
    right();
  }
  if (false) {
    dead();
  }
}

function left() {
  snap("C2-left");
}

function right() {
  snap("C2-right");
}

function dead() {
  snap("C3-dead");
}

function h1() {
  snap("C4-handler");
}

const handlers = { h1 };

function dispatch(name) {
  handlers[name]();
}

function viaCallback() {
  [1].forEach(function cb() {
    snap("C5-callback");
  });
}

async function asyncCase() {
  await Promise.resolve();
  asyncLeaf();
}

function asyncLeaf() {
  snap("C9-async");
}

export async function run() {
  entry();
  await asyncCase();
}
