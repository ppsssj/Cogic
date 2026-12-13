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

for (let round = 0; round < 3; round += 1) {
  begin();
}
