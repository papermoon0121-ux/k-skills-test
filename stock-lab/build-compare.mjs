// compare.src.js를 고친 뒤 실행: node build-compare.mjs  →  compare.js
import {build} from "esbuild";
await build({
  entryPoints: ["compare.src.js"], outfile: "compare.js", bundle: true, minify: true, format: "iife", charset: "utf8", legalComments: "none",
  banner: {js: "/* Apache ECharts, ZRender, echarts-gl 포함 (Apache-2.0 / BSD-3-Clause) */"},
  plugins: [{name: "ext", setup(b) { // echarts-gl은 확장자 없이 불러서 echarts 6에서 못 찾는다
    b.onResolve({filter: /^(echarts|zrender)\/lib\//}, (a) => a.path.endsWith('.js') ? undefined : b.resolve(a.path + ".js", {importer: a.importer, resolveDir: a.resolveDir, kind: a.kind}));
  }}],
});
