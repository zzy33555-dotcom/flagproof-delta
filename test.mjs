import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {runInNewContext} from "node:vm";
import {parseReport, compareReports, summary, exitCode, MAX_BYTES} from "./delta.mjs";

const read = name => readFileSync(new URL(name, import.meta.url));
const base = parseReport(read("before.json")), next = parseReport(read("after.json"));
const clone = value => structuredClone(value);
function altered(change) {
  const doc = clone(base);
  change(doc.reports[0],doc);
  return doc;
}
const run = (args, input="") => spawnSync(process.execPath,["cli.mjs",...args],
  {cwd:new URL(".",import.meta.url), encoding:"utf8", input});
const clean = {new:0, existing:2, gone:0, unscanned:0};

test("a regression and a disappearance can cancel in the headline count",()=>{
  const diff = compareReports(base,next);
  assert.deepEqual(diff.counts, {new:1,existing:1,gone:1,unscanned:0});
  assert.deepEqual(diff.rows.find(r=>r.status==="new").finding.added,["--formato"]);
  assert.equal(diff.rows.find(r=>r.status==="existing").finding.location,6);
  assert.equal(exitCode(diff),1);
  assert.equal(exitCode(diff,{advisory:true}),0);
});
test("line shifts and row order do not matter",()=>{
  const changed=altered(r=>r.findings.reverse().forEach(f=>f.location+=50));
  assert.deepEqual(compareReports(base,changed).counts,clean);
});
test("catalog paths form separate namespaces, even for identical basenames",()=>{
  const alt=altered(r=>r.name="second/zh_CN.po");
  const doc=clone(base);
  doc.reports.push(alt.reports[0]);
  const result=compareReports(base,doc);
  assert.equal(result.counts.new,2);
  assert.equal(result.counts.existing,2);
});
test("duplicate findings match one-to-one in either direction",()=>{
  const twice=altered(r=>r.findings.push(clone(r.findings[0])));
  assert.equal(compareReports(base,twice).counts.new,1);
  assert.equal(compareReports(twice,base).counts.gone,1);
});
for (const [field,value] of [["form",0],["context","export"],["source","different --dry-run"],["target","措辞改变 --dryrun"]]) {
  test("recheck changed "+field,()=>{
    const r=altered(file=>file.findings[0][field]=value);
    assert.equal(compareReports(base,r).counts.new,1);
  });
}
test("option list order is not significant and inputs remain unchanged",()=>{
  const one=altered(r=>r.findings[0].missing.push("--another"));
  const two=clone(one);
  two.reports[0].findings[0].missing.reverse();
  const copy=clone(one);
  assert.deepEqual(compareReports(one,two).counts,clean);
  assert.deepEqual(one,copy);
});
test("the same entry with a different flag set needs review",()=>{
  const alt=altered(r=>r.findings[0].added=["--else"]);
  assert.equal(compareReports(base,alt).counts.new,1);
});
test("loss of a file never counts as a fix, even in advisory mode",()=>{
  const alt=altered(r=>r.name="elsewhere.po");
  const delta=compareReports(base,alt);
  assert.deepEqual(delta.counts,{new:2,existing:0,gone:0,unscanned:2});
  assert.equal(delta.coverage[0].metric,"absent");
  assert.equal(exitCode(delta,{advisory:true}),2);
});
test("a missing zero-finding catalog also blocks the gate",()=>{
  const old=altered(r=>r.findings=[]);
  const delta=compareReports(old,altered(r=>r.name="other.po"));
  assert.equal(delta.counts.unscanned,0);
  assert.equal(exitCode(delta),2);
});
test("coverage policy can escalate skipped pairs and fewer checks",()=>{
  const d=compareReports(base,altered(r=>{r.checked--;r.withOptions--;r.skipped.fuzzy++;}));
  assert.deepEqual(d.coverage.map(x=>x.metric),["checked","fuzzy"]);
  assert.equal(exitCode(d),0);
  assert.equal(exitCode(d,{strictCoverage:true,advisory:true}),2);
});
test("manual reports from the offline scanner may have empty skip counts",()=>{
  const doc=altered(r=>{r.format="text";r.skipped={};});
  assert.equal(exitCode(compareReports(doc,doc)),0);
});
test("summary leaves out private message data and unknown finding fields",()=>{
  const doc=altered(r=>Object.assign(r.findings[0],{source:"private",target:"private",context:"private",extra:"private"}));
  const result=summary(compareReports(base,doc));
  assert.ok(!JSON.stringify(result).includes("private"));
  assert.equal(result.rows.find(r=>r.status==="new").added[0],"--dryrun");
});
test("invalid encoding, invalid JSON, missing reports and oversized inputs stop",()=>{
  for(const bytes of [Buffer.from([0xff]),Buffer.from("{"),Buffer.from("{}"),new Uint8Array(MAX_BYTES+1)])
    assert.throws(()=>parseReport(bytes));
  assert.throws(()=>compareReports(base,{...next,reports:[]}));
});
test("fail closed on partial, duplicate or incompatible inputs",()=>{
  for (const damage of [
    (r,d)=>d.errors.push({message:"input failed"}), (r,d)=>d.reports.push(r),
    (r,d)=>d.version="9.8.7", r=>r.format="mo", r=>r.findings[0].added=["--!?"],
    r=>r.findings[0].location=0, r=>r.checked=-1, r=>delete r.skipped.empty,
    r=>r.withOptions=0,r=>r.findings[1].missing=[],r=>r.findings[0].added=["--dry-run"]
  ]) assert.throws(()=>compareReports(base,altered(damage)));
});
test("CLI returns the right three statuses",()=>{
  assert.equal(run(["before.json","before.json"]).status,0);
  assert.equal(run(["before.json","after.json"]).status,1);
  assert.equal(run(["--advisory","before.json","after.json"]).status,0);
  assert.equal(run(["before.json","missing.json"]).status,2);
  assert.equal(run(["-","-"]).status,2);
  assert.equal(run(["--oops"]).status,2);
});
test("stdin and JSON work together, without source text",()=>{
  const p=run(["--json","before.json","-"],read("after.json"));
  assert.equal(p.status,1);
  assert.equal(JSON.parse(p.stdout).counts.existing,1);
  assert.ok(!p.stdout.includes("选择格式"));
});
test("CLI rejects missing files and malformed reports in advisory mode",()=>{
  const changed=altered(r=>r.name="other.po");
  assert.equal(run(["--advisory","before.json","-"],JSON.stringify(changed)).status,2);
  assert.equal(run(["--advisory","before.json","-"],"{").status,2);
});
test("input paths cannot add log lines or terminal escape sequences",()=>{
  const data=altered(r=>r.name="test\n::error::bad\x1b[2m");
  const p=run(["before.json","-"],JSON.stringify(data));
  assert.doesNotMatch(p.stdout,/\n::error::|\x1b/);
  assert.match(p.stdout,/\\u\{a\}/);
});
test("standalone script runs against a small DOM stub, swaps and filters",async()=>{
  const html=read("review.html").toString();
  const script=html.split("<script>")[1].split("</script>")[0];
  assert.doesNotMatch(script,/innerHTML|fetch\(|XMLHttpRequest/);
  const node=()=>({children:[],value:"",setAttribute(k,v){this[k]=v;},
    append(...items){this.children.push(...items);},replaceChildren(...items){this.children=items;}});
  const ids=Object.fromEntries([...html.matchAll(/ id="([\w-]+)"/g)].map(m=>[m[1],node()]));
  const document={documentElement:{},getElementById:k=>ids[k],createElement:node,querySelectorAll:()=>[]};
  runInNewContext(script,{document,navigator:{language:"en"},TextDecoder,Uint8Array});
  assert.equal(ids.list.children.length,3);
  ids.stats.children[0].onclick();
  assert.equal(ids.list.children.length,1);
  ids.search.value="--dryrun"; ids.search.oninput();
  assert.equal(ids.list.children.length,0);
  ids.swap.onclick();
  assert.equal(ids.a.textContent,"after.json");
  ids.lang.onclick();
  assert.equal(document.documentElement.lang,"zh-CN");
  const fake = name=>({name,size:1000,arrayBuffer:async()=>read(name)});
  ids.fileA.files=[fake("before.json")]; await ids.fileA.onchange();
  assert.equal(ids.save.disabled,true);
  assert.equal(ids.list.children.length,0);
  ids.fileB.files=[fake("after.json")]; await ids.fileB.onchange();
  assert.equal(ids.save.disabled,false);
  assert.equal(ids.list.children.length,3);
  ids.fileB.files=[fake("LICENSE")]; await ids.fileB.onchange();
  assert.equal(ids.save.disabled,true);
  assert.ok(ids.error.textContent.length);
});
test("strict coverage is opt-in on the command line",()=>{
  const fewer=JSON.stringify(altered(r=>r.skipped.empty++));
  assert.equal(run(["before.json","-"],fewer).status,0);
  const strict=run(["--strict-coverage","--advisory","--json","before.json","-"],fewer);
  assert.equal(strict.status,2);
  assert.equal(JSON.parse(strict.stdout).coverage[0].metric,"empty");
});
test("a single repeated finding in a large catalog is still one extra record",()=>{
  const repeated=altered(r=>{
    r.checked=r.withOptions=10001;
    r.findings=Array(10000).fill(r.findings[0]);
  });
  const extra=clone(repeated);
  extra.reports[0].findings.push(extra.reports[0].findings[0]);
  assert.deepEqual(compareReports(repeated,extra).counts, {existing:10000,new:1,gone:0,unscanned:0});
});
