"use strict";
const assert = require("node:assert/strict");
const { parseMapBytes } = require("./map-renderer.js");

const parsed = parseMapBytes(Uint8Array.from([3, 2, 0, 1, 255, 4, 5, 6]));
assert.equal(parsed.width, 3);
assert.equal(parsed.height, 2);
assert.deepEqual(Array.from(parsed.tiles), [0, 1, 255, 4, 5, 6]);
assert.throws(() => parseMapBytes(Uint8Array.from([0, 2, 1, 2])), /Kích thước/);
assert.throws(() => parseMapBytes(Uint8Array.from([2, 2, 1, 2, 3])), /Kích thước/);
assert.throws(() => parseMapBytes(Uint8Array.from([2, 2, 1, 2, 3, 4, 5])), /Kích thước/);
assert.throws(() => parseMapBytes(Uint8Array.from([2, 2])), /không hợp lệ/);
console.log("Map binary parser tests passed");

assert.deepEqual(require("./map-renderer.js").assetScales(1), [1, 4, 3, 2]);
assert.deepEqual(require("./map-renderer.js").assetScales(2), [3, 4, 2, 1]);
assert.deepEqual(require("./map-renderer.js").assetScales(3), [4, 3, 2, 1]);
assert.deepEqual(require("./map-renderer.js").assetScales(0), [1, 4, 3, 2]);
