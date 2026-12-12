// c1 (Art. 9.2), legătura din pagină: tests/demo-label.test.ts verifică piesele din lib/, dar eticheta ajunge pe
// ecran, în PNG-uri și în textul de share doar prin app/wrapped/page.tsx (fișier L2, în redesign). Fără testul ăsta,
// o rescriere a paginii care pierde eticheta trece toată suita. Citim arborele TypeScript, nu textul, ca să nu pice
// la o reformatare. Dacă restructurezi pagina și testul pică, păstrează regula (story-ul demo poartă
// DEMO_FESTIVAL_LABEL, story-ul real numele simplu) și adaptează testul.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const parse = (rel: string) =>
  ts.createSourceFile(rel, readFileSync(join(__dirname, "..", rel), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function all<T extends ts.Node>(root: ts.Node, pick: (n: ts.Node) => n is T): T[] {
  const out: T[] = [];
  (function walk(n: ts.Node) {
    if (pick(n)) out.push(n);
    ts.forEachChild(n, walk);
  })(root);
  return out;
}
const callsTo = (root: ts.Node, callee: string) =>
  all(root, ts.isCallExpression).filter((c) => ts.isIdentifier(c.expression) && c.expression.text === callee);
const fnNamed = (sf: ts.SourceFile, name: string) => all(sf, ts.isFunctionDeclaration).find((f) => f.name?.text === name);

describe("app/wrapped/page.tsx duce eticheta demo-ului până la StoryScreen", () => {
  const sf = parse("app/wrapped/page.tsx");
  const src = (n: ts.Node | undefined) => n?.getText(sf) ?? "";
  const buildDemo = fnNamed(sf, "buildDemo");
  const onConfirm = fnNamed(sf, "onConfirm");

  it("buildDemo: extras (pastila de pe fiecare slide) cu DEMO_FESTIVAL_LABEL", () => {
    expect(buildDemo, "funcția buildDemo").toBeDefined();
    const calls = callsTo(buildDemo!, "buildStoryExtras");
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(src(c.arguments[2])).toBe("DEMO_FESTIVAL_LABEL");
  });

  it("onConfirm (poze și „Fără poze”): extras cu numele simplu", () => {
    expect(onConfirm, "funcția onConfirm").toBeDefined();
    const calls = callsTo(onConfirm!, "buildStoryExtras");
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(src(c.arguments[2])).not.toContain("DEMO_FESTIVAL_LABEL");
  });

  it("festivalName (footer-ul PNG-urilor, textul de share) = eticheta doar cât story-ul de pe ecran e demo-ul", () => {
    const labelled = all(sf, ts.isJsxAttribute)
      .filter((a) => src(a.name) === "festivalName")
      .filter((a) => ts.isJsxOpeningLikeElement(a.parent.parent) && src(a.parent.parent.tagName) === "StoryScreen")
      .map((a) => (a.initializer && ts.isJsxExpression(a.initializer) ? a.initializer.expression : undefined))
      .filter((e): e is ts.ConditionalExpression => !!e && ts.isConditionalExpression(e) && src(e.whenTrue) === "DEMO_FESTIVAL_LABEL");
    expect(labelled, "<StoryScreen festivalName={steag ? DEMO_FESTIVAL_LABEL : META.festivalName}>").toHaveLength(1);
    expect(src(labelled[0].whenFalse)).toBe("META.festivalName");

    // steagul e o stare: const [steag, setSteag] = useState(false)
    const flag = src(labelled[0].condition);
    const decl = all(sf, ts.isVariableDeclaration).find(
      (d) => ts.isArrayBindingPattern(d.name) && src(d.name.elements[0]) === flag,
    );
    expect(decl, `useState pentru ${flag}`).toBeDefined();
    expect(src(decl!.initializer)).toMatch(/^useState\(false\)$/);
    const setter = src((decl!.name as ts.ArrayBindingPattern).elements[1]);
    expect(callsTo(buildDemo!, setter).map((c) => src(c.arguments[0]))).toEqual(["true"]);
    expect(callsTo(onConfirm!, setter).map((c) => src(c.arguments[0]))).toEqual(["false"]);

    // orice funcție care pune un story pe ecran setează și steagul (altfel rămâne cel al story-ului de dinainte)
    const owner = (n: ts.Node) => {
      let p = n.parent;
      while (p && !ts.isFunctionLike(p)) p = p.parent;
      return p;
    };
    const puts = callsTo(sf, "setSlides").filter((c) => src(c.arguments[0]) !== "[]");
    expect(puts.length).toBeGreaterThan(0);
    for (const c of puts) {
      const f = owner(c);
      const name = f && "name" in f && f.name ? src(f.name) : "o funcție anonimă";
      expect(f && callsTo(f, setter).length, `${name} pune slide-uri fără ${setter}(…)`).toBeGreaterThan(0);
    }
  });

  it("capsula „Demo · date fictive” (design v2, fără footer în scene) vine din același steag, nu din ?demo", () => {
    const onStory = (name: string) =>
      all(sf, ts.isJsxAttribute).filter(
        (a) => src(a.name) === name && ts.isJsxOpeningLikeElement(a.parent.parent) && src(a.parent.parent.tagName) === "StoryScreen",
      );
    const expr = (a: ts.JsxAttribute | undefined) =>
      a?.initializer && ts.isJsxExpression(a.initializer) ? a.initializer.expression : undefined;
    const demo = onStory("demo");
    expect(demo, "<StoryScreen demo={steag}>").toHaveLength(1);
    const festival = expr(onStory("festivalName")[0]);
    expect(festival && ts.isConditionalExpression(festival)).toBe(true);
    expect(src(expr(demo[0]))).toBe(src((festival as ts.ConditionalExpression).condition));
  });
});

describe("app/qa/story/page.tsx (capturile de QA arată demo-ul ca juriul)", () => {
  it("extras demo cu DEMO_FESTIVAL_LABEL", () => {
    const sf = parse("app/qa/story/page.tsx");
    const calls = callsTo(sf, "buildStoryExtras");
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c.arguments[2]?.getText(sf)).toBe("DEMO_FESTIVAL_LABEL");
  });
});
