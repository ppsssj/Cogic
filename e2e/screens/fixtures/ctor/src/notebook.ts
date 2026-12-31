// The survey's Q2 example (cogic-review-workbench, G1 content, Q2 version 1.1), unchanged.
class Notebook {
  constructor(title: string) {
    console.log(title);
  }

  open() {}
}

function main() {
  new Notebook("Daily");
}

export { main, Notebook };
