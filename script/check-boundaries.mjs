#!/usr/bin/env node
/**
 * Boundary-check starter (goal-loop maintenance scaffold).
 *
 * No-ops cleanly when it cannot infer a stack and prints how to wire the real boundary tool.
 * Replace the TODO at the end with the real check once the stack is known.
 *
 * Run: node script/check-boundaries.mjs   (or: bun script/check-boundaries.mjs)
 */
import { statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const has = (name) => { try { statSync(join(root, name)); return true; } catch (error) { return error?.code !== "ENOENT" && error?.code !== "ENOTDIR"; } }; // looped manifest (ELOOP) counts present

// No source root and only content markers means a static/content site: no module graph to guard.
const isContentSite = () => !["src", "app", "lib", "features", "packages", "index.js", "index.ts", "main.js", "main.ts"].some(has) && ["index.html", "content", "_posts", "public", "assets"].some(has);

function detectStack() {
  if (isContentSite()) return "content";
  if (["package.json", "tsconfig.json", "deno.json"].some(has)) return "js";
  if (["pyproject.toml", "setup.py", "setup.cfg", "requirements.txt"].some(has)) return "python";
  if (["build.gradle", "build.gradle.kts", "pom.xml"].some(has)) return "jvm";
  if (has("Cargo.toml")) return "rust";
  if (has("go.mod")) return "go";
  return "unknown";
}

const guidance = {
  content: "Content/static site detected: no application source graph, so the app -> features -> shared boundary rule is not applicable; this check stays a no-op (wire a code boundary tool if real modules appear).\n",
  js: "TypeScript/JavaScript detected.\n" +
    "  Wire one of:\n" +
    "  - dependency-cruiser: npm i -D dependency-cruiser && npx depcruise --init\n" +
    "  - eslint-plugin-boundaries: npm i -D eslint-plugin-boundaries, then add element rules in ESLint\n" +
    "  Enforce: app -> features -> shared; cross-feature only via features/*/index.ts.\n" +
    "  Then replace the TODO below with: npx depcruise src   (or: npx eslint .)",
  python: "Python detected.\n" +
    "  Wire import-linter: pip install import-linter, add [importlinter] to pyproject.toml,\n" +
    "  then define layered/forbidden contracts for app -> features -> shared.\n" +
    "  Then replace the TODO below with: lint-imports",
  jvm: "Java/Kotlin detected.\n" +
    "  Wire ArchUnit: add com.tngtech.archunit:archunit-junit5 and write an ArchitectureTest asserting\n" +
    "  the layered architecture app -> features -> shared.\n" +
    "  Then replace the TODO below with: ./gradlew test   (or: mvn -q test)",
  rust: "Rust detected. Enforce module direction with a test over the crate/module graph (app -> features -> shared).",
  go: "Go detected. Enforce import direction with a test that walks the package import graph (app -> features -> shared).",
  unknown: "Could not infer a stack. This starter no-ops until you pick a boundary tool.\n" +
    "  Language-agnostic option: write a test that builds the import graph and fails on any edge that\n" +
    "  breaks app -> features -> shared (cross-feature only via index.ts).",
};

const stack = detectStack();
process.stdout.write("check-boundaries: detected stack: " + stack + "\n");
process.stdout.write(guidance[stack] + "\n");
if (stack !== "content") {
  process.stdout.write("Boundary rule: app -> features -> shared; cross-feature imports only through index.ts.\n");
  process.stdout.write("This is a starter: wire the real tool above, then replace this no-op.\n");
}

// TODO: run the real boundary check and exit non-zero on a violation.
process.exit(0);
