const entryMarker = 1;

function begin() {
  const value = middle(1);
  return value;
}

function middle(value) {
  return finish(value);
}

function finish(value) {
  return value + 1;
}

function beginWithoutEnd() {
  return middleWithoutEnd();
}

function middleWithoutEnd() {
  return 2;
}

if (process.argv[2] === "end-first") {
  finish(0);
  begin();
} else if (process.argv[2] === "no-end") {
  beginWithoutEnd();
} else {
  begin();
}
