import importCss from "rollup-plugin-import-css";
import replace from "@rollup/plugin-replace";
import copy from "rollup-plugin-copy";
import babel from "@rollup/plugin-babel";
import terser from "@rollup/plugin-terser";
import nodeResolve from "@rollup/plugin-node-resolve";
import commonjs from "@rollup/plugin-commonjs";
import HJSON from "hjson";
import fs from "fs";

const isProd = process.env.NODE_ENV === "production";
const VERSION = JSON.parse(
  fs.readFileSync("./package.json").toString(),
).version;
const VIRTUAL_EMPTY = "virtual:empty-assets";

function writeManifest(browser, destDir) {
  return {
    buildEnd() {
      const raw = fs.readFileSync("manifest.hjson").toString();
      const obj = HJSON.parse(raw);
      obj.version = VERSION;
      obj.manifest_version = 3;

      if (obj.browser_action) {
        obj.action = obj.browser_action;
        delete obj.browser_action;
      }

      // move any URL patterns in permissions → host_permissions
      const urlPerms = (obj.permissions || []).filter((p) => p.includes("://"));
      obj.permissions = (obj.permissions || []).filter(
        (p) => !p.includes("://"),
      );
      obj.host_permissions = [
        ...(obj.host_permissions || []),
        ...urlPerms.filter((p) => !p.includes("fonts.googleapis")),
      ];

      obj.web_accessible_resources = [
        { resources: ["index.js"], matches: ["*://codeforces.com/*"] },
      ];

      if (obj.content_scripts) {
        obj.content_scripts = obj.content_scripts.map((cs) => ({
          ...cs,
          js: (cs.js || []).filter((f) => f !== "browser-polyfill.min.js"),
        }));
      }

      if (browser === "chrome") {
        obj.background = { service_worker: "background.js" };
      } else {
        obj.background = { scripts: ["background.js"] };
        obj.browser_specific_settings = {
          gecko: {
            id: "cfpp@alex-away.github.io",
            strict_min_version: "140.0",
            data_collection_permissions: {
              required: ["none"],
            },
          },
          gecko_android: {
            strict_min_version: "142.0",
          },
        };
      }

      fs.mkdirSync(destDir, { recursive: true });
      fs.writeFileSync(
        `${destDir}/manifest.json`,
        JSON.stringify(obj, null, 4),
      );
    },
  };
}

let metaContent;

function copyMeta(to) {
  return {
    buildStart() {
      metaContent = fs
        .readFileSync("./meta.js")
        .toString()
        .replace("{{VERSION}}", VERSION);
    },
    buildEnd() {
      fs.mkdirSync(to.replace(/\/[^/]+$/, ""), { recursive: true });
      fs.writeFileSync(to, metaContent);
    },
  };
}

function sharedPlugins(target) {
  return [
    nodeResolve({ browser: true, preferBuiltins: false }),
    // restrict commonjs to node_modules so JSX sources aren't parsed before Babel
    commonjs({ include: /node_modules/ }),
    babel({ exclude: "node_modules/**", babelHelpers: "bundled" }),
    importCss({ minify: isProd }),
    replace({
      preventAssignment: true,
      values: {
        "process.env.NODE_ENV": JSON.stringify(
          process.env.NODE_ENV || "development",
        ),
        "process.env.VERSION": JSON.stringify(VERSION),
        "process.env.TARGET": JSON.stringify(target),
      },
    }),
  ];
}

const sharedCopyTargets = [
  {
    src: ["src/popup.html", "src/custom.css", "src/common.css"],
    dest: "dist/chrome",
  },
  {
    src: ["src/popup.html", "src/custom.css", "src/common.css"],
    dest: "dist/firefox",
  },
];

const extensionBundle = (browser, input, name, file) => ({
  input,
  output: { format: "iife", name, file: `dist/${browser}/${file}` },
  plugins: [...sharedPlugins("extension"), ...(isProd ? [terser()] : [])],
});

const extensionIndex = (browser) => ({
  input: "src/index.js",
  output: { format: "iife", file: `dist/${browser}/index.js` },
  plugins: [...sharedPlugins("extension"), ...(isProd ? [terser()] : [])],
});

const contentScript = (browser) =>
  extensionBundle(
    browser,
    "src/contentScript.js",
    "cfppContent",
    "contentScript.js",
  );
const background = (browser) =>
  extensionBundle(
    browser,
    "src/background.js",
    "cfppBackground",
    "background.js",
  );
const popup = (browser) =>
  extensionBundle(browser, "src/popup.js", "cfppPopup", "popup.js");

const staticAssets = {
  input: VIRTUAL_EMPTY,
  output: { format: "esm", file: "dist/.assets-generated.js" },
  plugins: [
    {
      name: "empty-assets",
      resolveId(id) {
        if (id === VIRTUAL_EMPTY) return id;
      },
      load(id) {
        if (id === VIRTUAL_EMPTY) return "export default null;";
      },
    },
    copy({
      targets: [
        ...sharedCopyTargets,
        { src: "assets/icons/**", dest: "dist/chrome/icons" },
        { src: "assets/icons/**", dest: "dist/firefox/icons" },
        { src: "assets/cf++ logo.svg", dest: "dist/chrome/icons" },
        { src: "assets/cf++ logo.svg", dest: "dist/firefox/icons" },
      ],
      copyOnce: true,
    }),
    writeManifest("chrome", "dist/chrome"),
    writeManifest("firefox", "dist/firefox"),
  ],
};

const userscript = {
  input: "src/index.js",
  output: {
    format: "iife",
    file: "dist/userscript/script.user.js",
    banner: () => metaContent,
  },
  plugins: [
    ...sharedPlugins("userscript"),
    copyMeta("dist/userscript/script.meta.js"),
  ],
};

const tests = {
  input: "test/index.js",
  output: { format: "cjs", file: "test/bundle.js" },
  external: ["tape", "tap-diff", "puppeteer", "path"],
  plugins: [
    nodeResolve({ browser: true, preferBuiltins: false }),
    commonjs({ include: /node_modules/ }),
    babel({ exclude: "node_modules/**", babelHelpers: "bundled" }),
    importCss({ minify: false }),
    replace({
      preventAssignment: true,
      values: {
        "process.env.NODE_ENV": JSON.stringify("production"),
        "process.env.VERSION": JSON.stringify(VERSION),
        "process.env.TARGET": JSON.stringify("extension"),
      },
    }),
  ],
};

const TARGET = process.env.BUILD_TARGET;

let configs;
if (TARGET === "chrome") {
  configs = [
    extensionIndex("chrome"),
    contentScript("chrome"),
    background("chrome"),
    popup("chrome"),
    staticAssets,
  ];
} else if (TARGET === "firefox") {
  configs = [
    extensionIndex("firefox"),
    contentScript("firefox"),
    background("firefox"),
    popup("firefox"),
    staticAssets,
  ];
} else if (TARGET === "userscript") {
  configs = [userscript];
} else if (TARGET === "test") {
  configs = [tests];
} else {
  configs = [
    extensionIndex("chrome"),
    contentScript("chrome"),
    background("chrome"),
    popup("chrome"),
    extensionIndex("firefox"),
    contentScript("firefox"),
    background("firefox"),
    popup("firefox"),
    staticAssets,
    userscript,
  ];
}

export default configs;
