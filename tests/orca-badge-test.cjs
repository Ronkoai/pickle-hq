// Exercise the actual timeline renderer with a minimal DOM double.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../js/app.js"), "utf8");
const start = source.indexOf("    filtered.forEach(function (l) {");
const end = source.indexOf("    sec.appendChild(list);", start);
assert(start >= 0 && end > start);
const renderer = source.slice(start, end);
function el(tag, className, text) {
  return {tag, className, text, dataset: {}, children: [], appendChild(child) {this.children.push(child);}};
}
const filtered = [
  {agent_name: "Orca", agent_role: "카피라이터"},
  {agent_name: "oRcA-codex", agent_role: "디자이너"},
  {agent_name: "worker", agent_role: "orca-codex"},
  {agent_name: "worker", agent_role: "ORCA-codex"},
  {agent_name: "human", agent_role: "카피라이터"},
  {agent_name: "scorca", agent_role: "x-orca-codex"},
  {},
].map(log => ({...log, zone:"studio", message:"fixture", created_at:"2026-12-05"}));
const list = el("ol", "tl-list");
vm.runInNewContext(renderer, {filtered, list, el, zoneOf: () => ({icon:"🎨",name:"작업실"}),
  stepLabel: value => value, timeLabel: value => value, safeUrl: () => ""});
list.children.forEach((li, i) => {
  const meta = li.children[1].children[0];
  assert.equal(meta.children.filter(child => child.className === "orca-chip").length, i < 4 ? 1 : 0);
  assert.equal(li.dataset.role, filtered[i].agent_role || "참여자");
  assert.equal(meta.children.find(child => child.className === "role-chip").text, filtered[i].agent_role || "참여자");
});
console.log("PASS actual timeline renderer: mixed-case names, role-only codes, ordinary/missing authors, existing role markers");
if (process.argv[2]) {
  const escape = text => String(text || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
  const html = node => `<${node.tag} class="${node.className}"${node.dataset.role ? ` data-role="${escape(node.dataset.role)}"` : ""}>${escape(node.text)}${node.children.map(html).join("")}</${node.tag}>`;
  const css = fs.readFileSync(path.join(__dirname, "../css/style.css"), "utf8");
  fs.writeFileSync(process.argv[2], `<!doctype html><meta charset="utf-8"><style>${css}</style><main style="max-width:700px;margin:40px auto"><h1>Offline timeline renderer fixture</h1>${html(list)}</main>`);
}
