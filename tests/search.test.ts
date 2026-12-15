import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

const resolver = registerHooks({resolve(specifier, context, nextResolve) {
  if (/^\.\.?\/[a-z-]+$/.test(specifier)) return nextResolve(specifier+".ts",context);
  return nextResolve(specifier,context);
}});
const {handle} = await import("../src/plugin.ts");
const {parseSearchTarget, candidateIDs} = await import("../src/search.ts");
resolver.deregister();

test("links and ids that name a title are recognised", ()=>{
  const wd = {wikidata:"Q12345"};
  assert.deepEqual(parseSearchTarget("Q12345"),wd);
  assert.deepEqual(parseSearchTarget(" q12345 "),wd);
  assert.deepEqual(parseSearchTarget("https://www.wikidata.org/wiki/Q12345"),wd);
  assert.deepEqual(parseSearchTarget("http://www.wikidata.org/entity/Q12345"),wd);
  assert.deepEqual(parseSearchTarget("wikidata.org/wiki/Q12345?uselang=en#P400"),wd);
  assert.deepEqual(parseSearchTarget("https://m.wikidata.org/wiki/Q12345"),wd);
  assert.deepEqual(parseSearchTarget("https://www.wikidata.org/wiki/Special:EntityPage/Q12345"),wd);
  assert.deepEqual(parseSearchTarget("https://hh.gbdev.io/game/tuff"),{ids:["homebrew-tuff"]});
  assert.deepEqual(parseSearchTarget("hh.gbdev.io/game/rex-runner-gb/"),{ids:["homebrew-rex-runner-gb"]});
  assert.deepEqual(parseSearchTarget("https://hh3.gbdev.io/game/gbc_card_game?x=1"),{ids:["homebrew-gbc_card_game"]});
  for (const id of ["platform-gba","rom-0123456789abcdef","wikidata-nes-Q12345","homebrew-tuff"]) {
    assert.deepEqual(parseSearchTarget(id),{ids:[id]});
  }
  for (const query of [
    "", "Q0", "Q", "Tetris", "Q12345 Tetris", "rom-xyz", "wikidata-nes-12345",
    "https://www.wikidata.org/wiki/P400", "https://www.wikidata.org/wiki/Q12345/extra",
    "https://evil.example/wiki/Q12345", "https://wikidata.org.evil.example/wiki/Q12345",
    "https://hh.gbdev.io/games", "https://hh.gbdev.io/game/../x", "https://hh.gbdev.io/game/a%2Fb",
  ]) assert.equal(parseSearchTarget(query),undefined,query);
});

test("a bare Wikidata id is looked up on every platform", ()=>{
  const ids = candidateIDs({wikidata:"Q7"});
  assert(ids.includes("wikidata-nes-Q7") && ids.includes("wikidata-gba-Q7") && ids.includes("wikidata-mame2003plus-Q7"));
});

function withStore(t:any, rows:any[]) {
  const items = new Map(rows.map(item=>[item.id,item]));
  const cursors:string[] = [];
  const previous = Object.getOwnPropertyDescriptor(globalThis,"ether");
  Object.defineProperty(globalThis,"ether",{configurable:true,value:{
    kinds:{
      items:(_kind:string,cursor:string,limit:number)=>{
        cursors.push(cursor);
        const ids = [...items.keys()].sort().filter(id=>id>cursor);
        return {items:ids.slice(0,limit).map(id=>items.get(id)),nextCursor:ids.length>limit ? ids[limit-1] : ""};
      },
      upsert:()=>{ throw new Error("search must not write"); },
    },
    http:{fetch:()=>{ throw new Error("search must not make requests"); }},
  }});
  t.after(()=>{
    if (previous) Object.defineProperty(globalThis,"ether",previous);
    else Reflect.deleteProperty(globalThis,"ether");
  });
  return cursors;
}

const game = (id:string,parentId:string) => ({id,level:"game",parentId,title:id});
const store = [
  {id:"platform-nes",level:"system",title:"NES"},
  game("wikidata-nes-Q1","platform-nes"),
  game("wikidata-nes-Q12","platform-nes"),
  game("wikidata-nes-Q123","platform-nes"),
  game("wikidata-nes-Q124","platform-nes"),
  game("wikidata-snes-Q123","platform-snes"),
  game("homebrew-tuff","platform-gb"),
  game("homebrew-tuff2","platform-gb"),
  game("rom-0123456789abcdef","platform-nes"),
];
const search = (query:string, limit?:number) => handle({path:"/ether/v1/kinds/games/search",body:{query,limit}}).body.items.map((item:any)=>item.id);

test("search answers with the exact stored title", t=>{
  withStore(t,store);
  assert.deepEqual(search("https://www.wikidata.org/wiki/Q123"),["wikidata-nes-Q123","wikidata-snes-Q123"]);
  assert.deepEqual(search("Q12"),["wikidata-nes-Q12"]);
  assert.deepEqual(search("https://www.wikidata.org/entity/Q1"),["wikidata-nes-Q1"]);
  assert.deepEqual(search("Q123",1),["wikidata-nes-Q123"]);
  assert.deepEqual(search("https://hh.gbdev.io/game/tuff"),["homebrew-tuff"]);
  assert.deepEqual(search("homebrew-tuff2"),["homebrew-tuff2"]);
  assert.deepEqual(search("rom-0123456789abcdef"),["rom-0123456789abcdef"]);
  assert.deepEqual(search("platform-nes"),["platform-nes"]);
  assert.deepEqual(search("Q125"),[]);
  assert.deepEqual(search("homebrew-tuf"),[]);
  assert.deepEqual(search("Tetris"),[]);
  assert.deepEqual(search("wikidata-gb-Q123"),[]);
});

test("item detail reads the stored title", t=>{
  withStore(t,store);
  const detail = (id:string) => handle({path:"/ether/v1/kinds/games/items/"+encodeURIComponent(id)});
  assert.equal(detail("wikidata-nes-Q12").body.id,"wikidata-nes-Q12");
  assert.equal(detail("homebrew-tuff").body.id,"homebrew-tuff");
  assert.equal(detail("homebrew-tu").status,404);
  assert.equal(detail("").status,404);
  assert.equal(detail("%E0%A4%A").status,404);
});
