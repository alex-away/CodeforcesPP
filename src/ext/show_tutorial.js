/**
 * @file Adds a button to easily check the editorial/tutorial for a problem
 */

import dom from "../helpers/dom";
import env from "../env/env";
import { once } from "../helpers/Functional";
import * as config from "../env/config";
import * as events from "../helpers/events";
import { extractProblemCode } from "../helpers/cf_url";

function showModal() {
  dom.$(".cfpp-tutorial").classList.remove("cfpp-hidden");
}

function closeModal() {
  dom.$(".cfpp-tutorial").classList.add("cfpp-hidden");
}

async function getTutorialHTML(problemCode) {
  const csrf = env.global.Codeforces.getCsrfToken();
  const body = new URLSearchParams({ problemCode, csrf_token: csrf });

  const res = await fetch("/data/problemTutorial", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      "X-Csrf-Token": csrf,
      "X-Requested-With": "XMLHttpRequest",
    },
    body: body.toString(),
  });

  const data = await res.json();
  if (data.success) return data.html;

  const editorial = Array.from(
    document.querySelectorAll('[href*="/blog/entry/"]'),
  ).find((a) => /editorial|tutorial/i.test(a.innerText));
  if (editorial)
    throw new Error(`Tutorial unavailable — see editorial: ${editorial.href}`);

  throw new Error("Tutorial unavailable");
}

function createModalNodes() {
  let modalInner = <div className="cfpp-modal-inner">loading...</div>;
  let modal = (
    <div className="cfpp-modal cfpp-tutorial cfpp-hidden">
      <div className="cfpp-modal-background" onClick={closeModal} />
      {modalInner}
    </div>
  );

  dom.on(document, "keyup", (keyupEvent) => {
    if (keyupEvent.key == "Escape") closeModal();
  });

  return [modal, modalInner];
}

function addSpoilers(modalInner) {
  const getChildren = (node) => Array.from(node ? node.children : []);
  const setSpoiler = (state) => (node) =>
    node.classList.toggle("spoilered", state);

  /**
   * @param {Bool} state - set to true if you want to spoiler everything, false to unspoiler
   */
  function updateDOM(state) {
    getChildren(dom.$(".problem-statement>div", modalInner)).forEach((node) => {
      if (node.tagName == "UL")
        // Spoiler <li>s individually instead of the whole <ul>
        getChildren(node).forEach(setSpoiler(state));
      else setSpoiler(state)(node);
    });
  }

  updateDOM(config.get("tutorialSpoilers"));
  events.listen("tutorialSpoilers", updateDOM);

  let title = modalInner.children[0];
  title.appendChild(
    <span
      style="font-size: 0.65em; float: right; cursor: pointer;"
      onClick={() => config.toggle("tutorialSpoilers")}
    >
      Toggle spoilers
    </span>,
  );
}

const loadModal = once(async function () {
  let [modal, modalInner] = createModalNodes();
  document.body.appendChild(modal);

  return extractProblemCode(location.pathname)
    .then(getTutorialHTML)
    .then((html) => {
      const doc = new DOMParser().parseFromString(html, "text/html");
      Array.from(doc.body.childNodes).forEach((n) => modalInner.appendChild(n));
    })
    .then(() => addSpoilers(modalInner))
    .then(() => MathJax.Hub.Queue(() => MathJax.Hub.Typeset(modalInner)))
    .catch(
      (err) => (modalInner.innerText = `Failed to load the tutorial: ${err}`),
    );
});

/**
 * Creates a "Tutorial" button.
 * When clicked, the button will create a modal and fill it with the tutorial's content
 */
export const install = env.ready(function () {
  const problemRegex =
    /\/problemset\/problem\/|\/contest\/\d+\/problem\/(\w|\d)/i;
  if (!problemRegex.test(location.pathname)) return;

  let btn = (
    <a className="cfpp-tutorial-btn" style="cursor: pointer;">
      {" "}
      Tutorial{" "}
    </a>
  );
  dom.on(btn, "click", () => {
    loadModal();
    showModal();
  });

  // Load the tutorial if we're idle
  if ("requestIdleCallback" in env.global) {
    env.global.requestIdleCallback(loadModal, { timeout: 10000 });
  }

  dom.$(".second-level-menu-list").appendChild(<li>{btn}</li>);
});
