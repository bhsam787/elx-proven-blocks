/*
 * Adds setting fields to app/widgets/defs/<type>.json, once per list item or to a plain group.
 *   node scripts/defs/add-fields.mjs <type> <patch.json>
 * patch.json: [{ "group": "Benefit #", "after": "text_#", "fields": [{ "type": "url", "id": "link_#", "label": "Link" }] }]
 *   "#" = the item's number, so "Benefit #" patches every "Benefit 1", "Benefit 2"…; a group without "#" is patched once.
 *   "after": id of the field to put them behind (left out = the end of the group).
 * A field whose id exists already is skipped, so running a patch twice is safe.
 */
import fs from "node:fs";
const [type, patchFile] = process.argv.slice(2);
const file = new URL(`../../app/widgets/defs/${type}.json`, import.meta.url);
const raw = fs.readFileSync(file, "utf8");
const data = JSON.parse(raw);
const list = data.settings;
const number = (value, n) => JSON.parse(JSON.stringify(value).replaceAll("#", n));
let added = 0;
for (const { group, after, fields } of JSON.parse(fs.readFileSync(patchFile, "utf8"))) {
  const name = new RegExp(`^${group.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("#", "(\\d+)")}$`);
  let found = 0;
  for (let i = 0; i < list.length; i++) {
    const match = list[i].type === "header" && name.exec(list[i].content ?? "");
    if (!match) continue;
    found++;
    const n = match[1] ?? "";
    let end = i + 1;
    while (end < list.length && list[end].type !== "header") end++;
    let at = end;
    if (after) {
      at = list.findIndex((setting, k) => k > i && k < end && setting.id === after.replaceAll("#", n)) + 1;
      if (!at) throw new Error(`${type}: no "${after}" in "${list[i].content}"`);
    }
    const fresh = fields.map((field) => number(field, n)).filter((field) => !list.some((setting) => setting.id && setting.id === field.id));
    list.splice(at, 0, ...fresh);
    added += fresh.length;
  }
  if (!found) throw new Error(`${type}: no group "${group}"`);
}
fs.writeFileSync(file, JSON.stringify(data, null, /\n +"/.test(raw.slice(0, 60)) ? 2 : undefined) + (raw.endsWith("\n") ? "\n" : ""));
console.log(`${type}: ${added} fields added`);
