import {platforms} from "./discovery";

// Ether calls /search on a viewer's search of three or more characters and
// stores what comes back. Every title the plugin knows is already in Ether's
// store (it is a push kind), so Ether's own search finds titles. This answers
// what a title search can't: a Wikidata or Homebrew Hub link, a bare Q-id,
// or the plugin's own ids. It only reads stored items and makes no requests.

export type SearchTarget =
  | {ids:string[]}
  | {wikidata:string};

const qid = /^Q[1-9][0-9]{0,11}$/;
const slug = /^[a-zA-Z0-9_-]{1,90}$/;
const ownID = /^(?:platform-[a-z0-9]{1,40}|rom-[0-9a-f]{16}|wikidata-[a-z0-9]{1,40}-Q[1-9][0-9]{0,11}|homebrew-[a-zA-Z0-9_-]{1,90})$/;

function linkPath(query:string, hosts:RegExp):string|undefined {
  const match = /^(?:https?:\/\/)?([^/?#\s]+)(\/[^?#\s]*)?(?:[?#]\S*)?$/i.exec(query);
  if (!match || !hosts.test(match[1])) return undefined;
  try { return decodeURIComponent(match[2] || "/"); } catch { return undefined; }
}

/**
 * Reads a query that names a title: the plugin's ids (`platform-<system>`,
 * `rom-<hash>`, `wikidata-<system>-Q<n>`, `homebrew-<slug>`), a Wikidata
 * item (`Q<n>`, `wikidata.org/wiki/Q<n>`, `wikidata.org/entity/Q<n>`,
 * `wikidata.org/wiki/Special:EntityPage/Q<n>`), or a Homebrew Hub game
 * (`hh.gbdev.io/game/<slug>`).
 */
export function parseSearchTarget(query:string):SearchTarget|undefined {
  const text = String(query||"").trim();
  if (!text || text.length > 300) return undefined;
  if (ownID.test(text)) return {ids:[text]};
  if (/^q[1-9][0-9]{0,11}$/i.test(text)) return {wikidata:text.toUpperCase()};
  const wd = linkPath(text,/^(?:www\.|m\.)?wikidata\.org$/i);
  if (wd !== undefined) {
    const id = /^\/(?:wiki\/(?:Special:EntityPage\/)?|entity\/)(Q[1-9][0-9]{0,11})\/?$/i.exec(wd)?.[1]?.toUpperCase();
    return id && qid.test(id) ? {wikidata:id} : undefined;
  }
  const hh = linkPath(text,/^(?:www\.)?hh[0-9]*\.gbdev\.io$/i);
  if (hh !== undefined) {
    const name = /^\/game\/([^/]+)\/?$/.exec(hh)?.[1];
    return name && slug.test(name) ? {ids:["homebrew-"+name]} : undefined;
  }
  return undefined;
}

/** The ids a target could be stored under, in the order they're answered. */
export function candidateIDs(target:SearchTarget):string[] {
  if ("ids" in target) return target.ids;
  return Object.keys(platforms).map(system=>`wikidata-${system}-${target.wikidata}`);
}

// KindItems pages by external id, strictly after the cursor. Ids are plain
// ASCII, so the id with its last character stepped back and DEL appended
// sorts after every id before it and before the id itself.
function cursorBefore(id:string) {
  const last = id.charCodeAt(id.length-1);
  return id.slice(0,-1)+String.fromCharCode(last-1)+"\u007f";
}

/** The stored item with exactly this id, if there is one. */
export function storedItem(id:string):any {
  if (!id || !/^[\x21-\x7e]+$/.test(id)) return undefined;
  const page = ether.kinds.items("games",cursorBefore(id),1);
  const item = page?.items?.[0];
  return item?.id === id ? item : undefined;
}

export function search(body:any) {
  const limit = Math.max(1,Math.min(200,Number(body?.limit) || 50));
  const target = parseSearchTarget(typeof body?.query === "string" ? body.query : "");
  if (!target) return {items:[]};
  const items:any[] = [];
  for (const id of candidateIDs(target)) {
    if (items.length >= limit) break;
    const item = storedItem(id);
    if (item) items.push(item);
  }
  return {items};
}
