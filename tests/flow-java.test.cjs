'use strict';
// The Java shown in Flow compiles, and gives the lesson's own answers. Needs a JDK (the CI machines have one); without one it says "not run".
const assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process');
const has = b => { const r = spawnSync(b, ['-version'], { encoding: 'utf8' }); return !r.error && r.status === 0; };
const home = [process.env.JAVA_HOME && path.join(process.env.JAVA_HOME, 'bin'), '', '/opt/homebrew/opt/openjdk/bin', '/usr/local/opt/openjdk/bin'].filter(x => x != null).find(d => has(path.join(d, 'javac')));
if (home === undefined) { if (process.env.CI) throw Error('no JDK on the CI machine: the Java was not checked'); console.log('NOT RUN: no JDK here, the Java was not checked'); process.exit(0); }
global.window = global; for (const f of fs.readdirSync(path.join(__dirname, '..', 'flow')).filter(f => /^dsa[\w-]*\.js$/.test(f))) require('../flow/' + f);
const all = global.AfterhoursFlowLessons.filter(l => l.kind === 'dsa'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-java-')), S = JSON.stringify, ints = a => `new int[]{${a.join(',')}}`, grid = (g, t, f) => `new ${t}[][]{${g.map(r => `{${r.map(f).join(',')}}`).join(',')}}`;
// How a lesson's input becomes what LeetCode's method takes. Everything not named here is numbers, lists and text as they are.
const list = (a, loop = -1) => `H.list(${ints(a)},${loop})`, SPECIAL = {
  'dsa-reverse-list': a => [list(a[0])], 'dsa-list-cycle': a => [list(a[0], a[1])],
  'dsa-level-order': a => [`H.tree(${S(a[0])})`], 'dsa-valid-bst': a => [`H.tree(${S(a[0])})`],
  'dsa-count-islands': a => [grid(a[0], 'char', x => `'${x}'`)], 'dsa-connected-groups': a => [grid(a[0], 'int', x => x)],
  'dsa-course-order': a => [a[0], `new int[][]{${(a[1].match(/\d+\s*>\s*\d+/g) || []).map(r => { const [b, c] = r.split('>').map(Number); return `{${c},${b}}`; }).join(',')}}`],
};
const plain = v => Array.isArray(v) ? ints(v) : S(v);
const NODES = { ListNode: `static Solution.ListNode list(int[] a,int loop){Solution.ListNode[] n=new Solution.ListNode[a.length];for(int i=0;i<a.length;i++){n[i]=new Solution.ListNode(a[i]);if(i>0)n[i-1].next=n[i];}if(loop>=0&&a.length>0)n[a.length-1].next=n[loop];return a.length==0?null:n[0];}
 static String show(Object o){List<Integer> r=new ArrayList<>();if(o instanceof Boolean)return o.toString();for(Solution.ListNode n=(Solution.ListNode)o;n!=null;n=n.next)r.add(n.val);return r.toString();}`,
TreeNode: `static Solution.TreeNode tree(String s){String[] p=s.trim().isEmpty()?new String[0]:s.split(",");if(p.length==0||p[0].trim().equals("-"))return null;Solution.TreeNode root=new Solution.TreeNode(Integer.parseInt(p[0].trim()));Queue<Solution.TreeNode> q=new ArrayDeque<>();q.add(root);int i=1;while(i<p.length&&!q.isEmpty()){Solution.TreeNode n=q.remove();for(int side=0;side<2&&i<p.length;side++){String v=p[i++].trim();if(v.equals("-"))continue;Solution.TreeNode c=new Solution.TreeNode(Integer.parseInt(v));if(side==0)n.left=c;else n.right=c;q.add(c);}}return root;}
 static String show(Object o){return String.valueOf(o);}` };
const PLAIN = 'static String show(Object o){return o instanceof int[]?Arrays.toString((int[])o):String.valueOf(o);}';
const want = [], calls = [], files = [];
for (const l of all) {
  const pkg = l.id.replace(/\W/g, '_'), at = path.join(dir, pkg), cases = [...l.examples.map(e => e.args), l.args.map(a => a.value)], name = l.java.match(/public (?!class)[\w<>[\]]+ (\w+)\(/)?.[1]; fs.mkdirSync(at);
  const main = l.java.match(/^(?:public )?class (\w+)/m)[1]; fs.writeFileSync(path.join(at, main + '.java'), `package ${pkg};\n` + l.java);
  const body = cases.map(a => { want.push([l.id, a, l.solve(...structuredClone(a))]);
    if (main === 'Trie') return `{Trie t=new Trie();for(String w:new String[]{${a[0].map(S)}})t.insert(w);List<Boolean> r=new ArrayList<>();${a[1].map(q => q.endsWith('*') ? `r.add(t.startsWith(${S(q.slice(0, -1))}));` : `r.add(t.search(${S(q)}));`).join('')}System.out.println(r);}`;
    return `System.out.println(show(new Solution().${name}(${(SPECIAL[l.id]?.(a) || a.map(plain)).join(',')})));`; }).join('\n  ');
  const node = Object.keys(NODES).find(k => l.java.includes('class ' + k)); fs.writeFileSync(path.join(at, 'H.java'), `package ${pkg};\nimport java.util.*;\npublic class H {\n ${NODES[node] || PLAIN}\n public static void run(){\n  ${body}\n }\n}\n`);
  files.push(path.join(at, main + '.java'), path.join(at, 'H.java')); calls.push(pkg + '.H.run();');
}
fs.writeFileSync(path.join(dir, 'Main.java'), `public class Main{public static void main(String[] a){${calls.join('')}}}`); files.push(path.join(dir, 'Main.java'));
try {
  const c = spawnSync(path.join(home, 'javac'), ['-d', path.join(dir, 'out'), ...files], { encoding: 'utf8' }); assert.equal(c.status, 0, 'the Java does not compile:\n' + c.stderr);
  const r = spawnSync(path.join(home, 'java'), ['-cp', path.join(dir, 'out'), 'Main'], { encoding: 'utf8', timeout: 30000 }); assert.equal(r.status, 0, r.stderr);
  const got = r.stdout.trim().split('\n'); assert.equal(got.length, want.length);
  const bad = want.map(([id, a, w], i) => got[i] === w ? '' : `${id} ${S(a)}: Java says ${got[i]}, the lesson says ${w}`).filter(Boolean); assert.deepEqual(bad, []);
  console.log(`${all.length} Java solutions compile and agree with their lessons on ${want.length} inputs`);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
