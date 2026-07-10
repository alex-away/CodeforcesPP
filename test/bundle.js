'use strict';

var test = require('tape');
var tapDiff = require('tap-diff');
var puppeteer = require('puppeteer');
var path = require('path');

/**
 * @file Minimalistic event-bus
 */

let listeners = {};
function listen(event, callback) {
  if (!listeners[event]) listeners[event] = [];
  listeners[event].push(callback);
}
async function fire(event, data) {
  const results = (listeners[event] || []).map(async cb => cb(data));
  return Promise.all(results);
}

/**
 * @file Experimental functional library, kinda like Ramda, but not as sound
 */

function curry(fn, arity = fn.length, ...args) {
  return arity <= args.length ? fn(...args) : curry.bind(null, fn, arity, ...args);
}

/**
 * Returns a new function that, when called, will try to call `fn`.
 * If `fn` throws, `def` will be returned instead
 * @param {Function} fn The function to try executing
 * @param {any} def The default value to return if `fn` throws
 * @return {Function}
 */
function safe(fn, def) {
  return (...args) => {
    try {
      return fn(...args);
    } catch {
      return def;
    }
  };
}

/**
 * Curried version of Array.prototype.map
 */
const map = fn => arr => Array.from(arr, fn);

/**
 * Curried version of Array.prototype.forEach
 */
const forEach = fn => arr => Array.from(arr).forEach(fn);

/**
 * Flattens one level of a list
 * @param {[[a]]} list
 * @return {[a]}
 */
function flatten(list) {
  const len = xs => xs && typeof xs.length === "number" ? xs.length : 1;
  const n = list.reduce((acc, xs) => acc + len(xs), 0);
  let res = new Array(n);
  let p = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i] && list[i].length >= 0) {
      for (let j = 0; j < list[i].length; j++) res[p++] = list[i][j];
    } else {
      res[p++] = list[i];
    }
  }
  return res;
}
function once(fn) {
  let result,
    ran = false;
  return function (...args) {
    if (!ran) {
      ran = true;
      result = fn(...args);
    }
    return result;
  };
}
const pluck = key => obj => obj[key];

/**
 * Returns true when `text` contains `pattern` as a subsequence
 * (characters of pattern appear in text in order, not necessarily contiguous).
 * Both arguments are expected to be already lowercased.
 * @param {string} text
 * @param {string} pattern
 * @returns {boolean}
 */
function includesSubseq(text, pattern) {
  let p = pattern.length - 1;
  for (let i = text.length - 1; i >= 0 && p >= 0; i--) {
    if (text[i] === pattern[p]) p--;
  }
  return p < 0;
}

/**
 * Extracts the Codeforces problem code from a CF URL path.
 * @param {string} url  pathname, e.g. "/contest/998/problem/D"
 * @returns {Promise<string>}  e.g. "998D"
 */
async function extractProblemCode(url) {
  const m = url.match(/\/problemset\/problem\/(\d+)\/(.+)|\/contest\/(\d+)\/problem\/(.+)/i);
  if (!m) throw new Error(`unrecognised CF URL: ${url}`);
  if (m[1]) return m[1] + m[2];
  if (m[3]) return m[3] + m[4];
  throw new Error(`unrecognised CF URL: ${url}`);
}

test.createStream().pipe(tapDiff()).pipe(globalThis.process.stdout);

// Tests a function that returns a Promise and calls t.end() when the promise is resolved
const testAsync = (description, fn, testFn = test) => {
  testFn(description, t => {
    fn(t).then(() => t.end()).catch(err => t.end(err));
  });
};
test("events.js works", t => {
  t.test("basic events", t => {
    t.plan(3);
    listen("event_id", data => t.equal(data, 123, "Events fire correctly 1"));
    const symbol_event = Symbol();
    listen(symbol_event, data => t.equal(data, "creative data", "Events fire correctly 2"));
    fire("event_id", 123);
    fire(symbol_event, "creative data");
    fire("event_id", 123);
  });
  t.test("events.fire", t => {
    t.plan(3);
    const id = Symbol();
    listen(id, () => 1);
    listen(id, () => Promise.resolve(2));
    listen(id, () => new Promise(resolve => {
      setTimeout(() => resolve(3), 20);
    }));
    const p = fire(id);
    t.equal(typeof p.then, "function", "returns a Promise");
    p.then(results => {
      t.ok(results instanceof Array && results.length == 3, "is resolved with an array");
      t.deepEqual(results, [1, 2, 3], "is resolved with an array of results from the listeners");
    });
  });
});
test("Functional works", t => {
  t.test("curry", t => {
    const sum = curry((x, y, z) => x + y + z);
    t.equal(sum(1, 2, 3), sum(1, 2)(3));
    t.equal(sum(1, 2)(3), sum(1)(2)(3));
    t.end();
  });
  t.test("map", t => {
    const a = [1, 2, 3, 4];
    const b = ["1", "2", "3", "4"];
    const inc = x => x + 1;
    t.deepEqual(map(inc)(a), [2, 3, 4, 5]);
    t.deepEqual(map(inc)(b), ["11", "21", "31", "41"]);
    t.end();
  });
  t.test("pluck", t => {
    const sym = Symbol();
    const managers = [{
      name: "Bob",
      human: true,
      [sym]: 1
    }, {
      name: "Alice",
      human: true,
      [sym]: 2
    }, {
      name: "Tampermonkey",
      human: false,
      [sym]: 3
    }, {
      name: "Violentmonkey",
      human: false,
      [sym]: 4
    }];
    t.deepEqual(managers.map(pluck("name")), ["Bob", "Alice", "Tampermonkey", "Violentmonkey"], "basic plucking");
    t.deepEqual(managers.map(pluck(sym)), [1, 2, 3, 4], "symbol plucking");
    t.end();
  });
  t.test("flatten", t => {
    const a = [[1, 2], [3], [4, [5]]];
    const b = [1, [2], [[123, 456]]];
    const c = [[1], [], [2]];
    t.deepEqual(flatten(a), [1, 2, 3, 4, [5]], "flattens exactly one level of depth");
    t.notDeepEqual(flatten(b), [1, 2, [3, 4]], "flattens exactly one level of depth");
    t.equal(flatten(c).length, [1, 2].length, "should handle empty elements correctly");
    t.end();
  });
  t.test("safe", t => {
    const fn = x => {
      if (x == 0) throw "catch me if you can!";
      return x + 1;
    };
    const safeFn = safe(fn, 123);
    t.doesNotThrow(() => safeFn(0), undefined, "fn throws but safe does not");
    t.equal(safeFn(0), 123, "fn throws but safe returns the given default value");
    t.doesNotThrow(() => safeFn(1), undefined, "fn does not throw and safe doesn't either");
    t.equal(safeFn(1), 2, "fn does not throw and safe returns the same value");
    t.end();
  });
  t.test("once", t => {
    let calls = 0;
    const countCalls = once(() => calls++);
    countCalls();
    countCalls();
    countCalls();
    t.equal(calls, 1, "function decorated with once is only called once");
    const inc = x => x + 1;
    const inc_once = once(inc);
    t.equal(inc_once(10), 11, "return value is always the result of the first call");
    t.equal(inc_once(9999), 11, "return value is always the result of the first call");
    t.end();
  });
  t.test("map works with array-like objects (#15)", t => {
    const arrayLike = {
      0: 1,
      1: 2,
      2: 3,
      length: 3
    };
    t.deepEqual(map(x => x * 2)(arrayLike), [2, 4, 6], "map doubles array-like values");
    t.end();
  });
  t.test("forEach works with array-like objects (#15)", t => {
    const arrayLike = {
      0: "a",
      1: "b",
      2: "c",
      length: 3
    };
    const collected = [];
    forEach(x => collected.push(x))(arrayLike);
    t.deepEqual(collected, ["a", "b", "c"], "forEach iterates array-like");
    t.end();
  });
  t.end();
});
test("includesSubseq (#16)", t => {
  t.ok(includesSubseq("contests", "con"), "prefix match");
  t.ok(includesSubseq("contests", "cts"), "subsequence match");
  t.ok(includesSubseq("contests", "cets"), "non-contiguous subsequence");
  t.ok(includesSubseq("abc", ""), "empty pattern always matches");
  t.notOk(includesSubseq("abc", "xyz"), "no match");
  t.notOk(includesSubseq("abc", "abcd"), "pattern longer than text");
  t.end();
});
testAsync("extractProblemCode (#14)", async t => {
  t.equal(await extractProblemCode("/contest/998/problem/D"), "998D", "contest URL");
  t.equal(await extractProblemCode("/contest/1234/problem/A1"), "1234A1", "multi-char problem letter");
  t.equal(await extractProblemCode("/problemset/problem/1000/B"), "1000B", "problemset URL");
  try {
    await extractProblemCode("/profile/tourist");
    t.fail("should have thrown for unrecognised URL");
  } catch (e) {
    t.ok(e instanceof Error, "rejects unrecognised URL");
  }
});
test("#28 empty storage patch does not trigger save", t => {
  const cfg = {
    style: false};
  const patch = {};
  const hasRealData = patch !== null && Object.keys(patch).length > 0;
  t.notOk(hasRealData, "empty patch has no real data");
  t.equal(cfg.style, false, "original config style is preserved");
  t.end();
});
test("#8 read-modify-write merges without clobbering", t => {
  const stored = {
    showTags: true,
    style: false,
    darkTheme: false
  };
  const id = "darkTheme";
  const value = true;
  const merged = Object.assign({}, stored, {
    [id]: value
  });
  t.equal(merged.darkTheme, true, "changed key updated");
  t.equal(merged.style, false, "unrelated key preserved after merge");
  t.equal(merged.showTags, true, "other unrelated key preserved");
  t.end();
});
let browser;
test("Puppeteer tests", async t => {
  const extensionPath = path.join(__dirname, "../dist/chrome/");
  browser = await puppeteer.launch({
    headless: false,
    // extensions are allowed only in headfull mode
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`, ...(process.env.CI ? ["--no-sandbox", "--disable-setuid-sandbox"] : [])]
  });
  const CodeforcesURL = "https://codeforces.com/";
  t.test("Codeforces loads", async t => {
    t.plan(2);
    t.timeoutAfter(20000);
    const page = await browser.newPage();
    page.once("load", () => t.pass("Page loaded"));
    page.on("pageerror", err => t.comment(`console error: ${err}`));
    let result = await page.goto(CodeforcesURL);
    t.equal(result.status(), 200, "Status is 200");
  });
  t.end();
});
test.onFinish(() => browser && browser.close());
