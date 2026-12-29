import {build} from "esbuild";
import {mkdir} from "node:fs/promises";
await mkdir("docs/assets",{recursive:true});
await build({entryPoints:["src/main.tsx"],bundle:true,jsx:"automatic",minify:true,platform:"browser",format:"iife",target:["es2020"],outfile:"docs/assets/atlas.js",loader:{".svg":"dataurl"},define:{"process.env.NODE_ENV":'"production"'}});
console.log("Web compilada en docs/");
