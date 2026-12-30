"use strict";

const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

/** Runs the page's scripts together, as the browser does, and returns the named module. */
module.exports = function load(name, files) {
  const source = files.map((file) => readFileSync(join(__dirname, "..", "js", file), "utf8")).join("\n");
  return vm.runInNewContext(`${source}\n${name}`, { console });
};
