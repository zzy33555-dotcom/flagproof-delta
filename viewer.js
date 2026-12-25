// Inlined after the comparison module and two demo reports by build.mjs.
const words = {
  en: {
    offline:"Offline · Stays on this device", title:"Translation changes", sub:"Compare two Flagproof JSON reports and review new option errors.",
    demo:"Load example",save:"Export summary",base:"Baseline report",now:"Current report",open:"Choose JSON…",swap:"Swap reports",
    sample:"Example · Both scans found two issues. One disappeared and a new one took its place. Choose either report to start your own comparison.",
    need:"Choose both reports to compare. The example is cleared when you select your first file.",
    busy:"Reading report…", error:"Could not compare these reports.", invalid:"Could not read this file. Choose a complete Flagproof JSON report up to 16 MiB.",
    active:"catalogs before → after",new:"New",existing:"Existing",gone:"Gone",unscanned:"Unscanned", all:"All", filter:"Filter findings",search:"Search options, files or text",
    count:"Findings", none:"No findings match this filter.", clean:"Neither report has findings. Check coverage above.", more:"Show more", noFile:"catalog missing",
    source:"Source",target:"Translation",context:"Context",missing:"Missing",added:"Added",changed:"Spelling change",glyph:"Lookalike characters",
    footTitle:"Review before merging.",foot:"Gone means the exact finding no longer appears. A wording change can also cause this. Exports include all file names, positions and option names, without source text, translations or context.",
    lang:"简体中文"
  },
  zh: {
    offline:"离线检查 · 文件留在本机",title:"翻译差异复核",sub:"对比两份 Flagproof JSON 报告，找出本次新增的命令行参数问题。",
    demo:"载入示例",save:"导出摘要",base:"基准报告",now:"当前报告",open:"选择 JSON…",swap:"交换两份报告",
    sample:"示例 · 两次检查各有两条问题。一条旧问题消失了，同时出现一条新问题。点击上方任一报告，即可开始自己的对比。",
    need:"请选齐两份报告。载入第一个文件后会清空示例，避免混用。",busy:"正在读取报告…",error:"无法比较这两份报告。",invalid:"无法读取，请使用不超过 16 MiB 的完整 Flagproof JSON 报告。",
    active:"语言包数（基准 → 当前）",new:"新增",existing:"仍存在",gone:"已消失",unscanned:"未扫描",all:"全部",filter:"按状态筛选",search:"搜索参数、文件或文本",
    count:"复核条目",none:"没有符合筛选条件的条目。",clean:"两份报告都没有发现问题，请同时留意检查范围。",more:"显示更多",noFile:"未扫描该文件",
    source:"原文",target:"译文",context:"上下文",missing:"缺少参数",added:"新增参数",changed:"参数变化",glyph:"相似字符",
    footTitle:"合并前请复核。",foot:"「已消失」只表示这条记录不再完全匹配，改动措辞也会产生这种结果。导出摘要包含所有文件名、位置和参数名，省略原文、译文及上下文。",lang:"English"
  }
};
const $ = id => document.getElementById(id);
const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
let lang = navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en";
let slots, diff, example, status, size, problem = "", busy = false;
const t = key => words[lang][key];
const states = ["new","existing","gone","unscanned"];
const showName = s => s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "\uFFFD");
const statButtons = {};
for (const s of states) {
  const button = el("button", undefined, "stat " + s);
  button.onclick = () => { status = status === s ? "all" : s; size = 40; renderRows(); };
  statButtons[s] = button;
  $("stats").append(button);
}

function detail(row) {
  const {name,format,status: s,finding:f} = row;
  const item = el("details");
  const head = el("summary"), change = el("span", undefined, "change");
  const loc = showName(name) + (format === "mo" ? "#" : ":") + f.location + (f.form === null ? "" : "[" + f.form + "]");
  if (f.missing.length) change.append(el("span", "− " + f.missing.join(", "), "minus"));
  if (f.added.length) change.append(el("span",(f.missing.length ? "   " : "") + "+ " + f.added.join(", "), "plus"));
  head.append(el("span", t(s), "pill " + s), el("bdi", loc, "where"), change);
  const body = el("div", undefined, "info");
  for (const field of ["source","target"]) {
    const part = el("section");
    part.append(el("small", t(field)), el("p", f[field]));
    body.append(part);
  }
  body.append(el("div",t(f.kind) + (f.context ? " · " + t("context") + " / " + f.context : ""), "meta"));
  item.append(head, body);
  return item;
}

function renderRows() {
  for (const s of states) {
    const b = statButtons[s];
    b.setAttribute("aria-pressed",String(status === s));
    b.disabled = !diff;
    b.replaceChildren(el("span",t(s)),el("strong",diff ? String(diff.counts[s]) : "–"));
  }
  $("all").setAttribute("aria-pressed", String(status === "all"));
  const query = $("search").value.toLowerCase().trim();
  const rows = diff ? diff.rows.filter(({status:s,name,finding:f}) =>
    (status === "all" || s === status) && (!query ||
      [name,f.context,f.source,f.target,...f.added,...f.missing].some(v=>v.toLowerCase().includes(query)))) : [];
  $("list").replaceChildren(...rows.slice(0,size).map(detail));
  $("count").textContent = t("count") + (diff ? "  ·  " + rows.length : "");
  $("empty").textContent = diff?.rows.length ? t("none") : t("clean");
  $("empty").hidden = !diff || rows.length > 0;
  $("more").hidden = rows.length <= size;
}

function draw() {
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  for (const n of document.querySelectorAll("[data-i]")) n.textContent = t(n.dataset.i);
  $("lang").textContent = t("lang");
  $("swap").title = t("swap");
  $("swap").setAttribute("aria-label",t("swap"));
  $("stats").setAttribute("aria-label",t("filter"));
  $("search").placeholder = t("search");
  $("search").setAttribute("aria-label", t("search"));
  for (const id of ["a","b"]) $(id).textContent = slots[id] ? showName(slots[id].name) : t("open");
  for (const id of ["baseline","current","demo"]) $(id).disabled = busy;
  $("swap").disabled = busy || !slots.a || !slots.b;
  for (const id of ["save","all","search"]) $(id).disabled = !diff;
  $("notice").textContent = busy ? t("busy") : example ? t("sample") :
    diff ? t("active") + "   " + diff.beforeFiles + " → " + diff.afterFiles : problem ? "" : t("need");
  $("error").textContent = problem ? t(problem) + (problem === "error" ? " " + reason : "") : "";
  $("warnings").textContent = (diff?.coverage ?? []).map(c => showName(c.name) + " · " +
    (c.metric === "absent" ? t("noFile") : c.metric + " " + c.before + " → " + c.after)).join("\n");
  renderRows();
}
let reason = "";
function compare() {
  diff = null;
  problem = "";
  if (slots.a && slots.b) {
    try { diff = compareReports(slots.a.data,slots.b.data); }
    catch (e) { problem = "error"; reason = e.message; }
  }
  status = "all"; size = 40; $("search").value = "";
  draw();
}
function loadExample() {
  example = true;
  slots = {a:{name:"before.json",data:sampleA},b:{name:"after.json",data:sampleB}};
  compare();
}
async function load(id,file) {
  if (!file || busy) return;
  if (example) slots = {};
  example = false; busy = true; diff = null; slots[id] = null;
  problem = ""; draw();
  try {
    if (file.size > MAX_BYTES) throw new Error("Size limit");
    slots[id] = {name:file.name, data:parseReport(new Uint8Array(await file.arrayBuffer()))};
  } catch {
    busy = false; problem = "invalid"; draw(); return;
  }
  busy = false; compare();
}
for (const [button,input,id] of [["baseline","fileA","a"],["current","fileB","b"]]) {
  $(button).onclick = () => $(input).click();
  $(input).onchange = () => {
    const file = $(input).files[0];
    $(input).value = "";
    return load(id,file);
  };
}
$("swap").onclick = () => { [slots.a,slots.b] = [slots.b,slots.a]; compare(); };
$("lang").onclick = () => { lang = lang === "en" ? "zh" : "en"; draw(); };
$("demo").onclick = loadExample;
$("all").onclick = () => { status = "all"; size = 40; renderRows(); };
$("more").onclick = () => { size += 40; renderRows(); };
$("search").oninput = () => { size = 40; renderRows(); };
$("save").onclick = () => {
  if (!diff) return;
  const data = JSON.stringify(summary(diff), null, 2) + "\n";
  const url = URL.createObjectURL(new Blob([data], {type:"application/json"}));
  const link = el("a");
  link.href = url; link.download = "flagproof-delta-summary.json";
  document.body.append(link); link.click(); link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
};
loadExample();
