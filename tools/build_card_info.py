"""由如何月ポータル的卡片 JSON 產生 js/card_info.js

用法：python tools/build_card_info.py cards.json
cards.json 的取得方式：用瀏覽器開 https://witchcraft-ikangetsuportal.com/ ，
在 Console 執行 tools/export_cards_console.js，會下載 cards.json。

合併規則
- 卡名相同（忽略空白）＝同一張卡，各次收錄只當作不同卡圖
- 效果文字採最新收錄（id 最大）的版本；卡號用最早收錄的 id，之後更新也不會變
- 預設卡圖＝最新的通常／リメイク版，沒有的話用最早的プロモ
"""
import json, os, re, sys, unicodedata, datetime

# 來源沒有、或需要修正的內容（對照卡面）
FIXES = {
    604: {"text": "特別ルール：この札はゲーム開始前に自分が指定した数値・種族になる。⑩以上の場合、この札は弾幕攻撃を行える。（数値は①～⑫、種族は既存のものからそれぞれ1つ選択する。）\n※公式大会では使用できません。"},
    784: {"race": "星操術"},
    836: {"replace": ("自分手札から⑦以上", "自分手札から⑨以上")},
}
TYPO = [("すぺて", "すべて")]
CIRC = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫"


def key(s):
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", s))


def clean(s):
    for a, b in TYPO:
        s = s.replace(a, b)
    s = re.sub(r"^[①-⑫][^\n：]*スペル/[^\n：]*\n", "", s)  # 294：文字開頭混入「數值 種類/種族」
    return "\n".join(l.strip(" 　\t\r") for l in s.split("\n") if l.strip(" 　\t\r"))


def main(path):
    src = json.load(open(path, encoding="utf-8"))
    by_id = {c["id"]: c for c in src}
    groups = {}
    for c in sorted(src, key=lambda c: c["id"]):
        groups.setdefault(key(c["cardName"]), []).append(c)
    rows, arts, gid = [], {}, {}
    for g in groups.values():
        new = [c for c in g if (c.get("cardText") or "").strip()] or g
        c = new[-1]
        m = re.match(r"^『(.)《(.+?)》(.+)』$", g[0]["cardName"])
        text = FIXES.get(c["id"], {}).get("text") or clean(c.get("cardText") or "")
        rep = FIXES.get(c["id"], {}).get("replace")
        if rep:
            assert rep[0] in text or rep[1] in text, c["id"]
            text = text.replace(*rep)
        cid = str(g[0]["id"])
        for x in g:
            gid[x["id"]] = cid
        val = c["value"] or 0
        assert m and (val == 0 or CIRC[val - 1] == m[1]), c["cardName"]
        mark = [n for f, n in (("hasReiryoku", "霊力"), ("hasShuushuu", "蒐集")) if any(x[f] for x in g)]
        rows.append([cid, m[3].strip(), m[2].strip(), val, FIXES.get(c["id"], {}).get("race") or (c.get("race") or {}).get("name", ""), c["spellType"]["name"], text,
                     ",".join(mark), "|".join(x["character"]["name"] for x in c["cardCharacters"]), "", ""])
        reg = [x for x in g if x["categoryId"] in (1, 2)]
        d = reg[-1] if reg else g[0]
        order = [d] + [x for x in reversed(g) if x is not d]
        arts[cid] = [[str(x["id"]), re.sub(r"デッキ$", "", x["deck"]["name"])] for x in order]
    # originalCardId 指向不同名的卡：效果相同＝同效果；不同＝原版／重製版
    row = {r[0]: r for r in rows}
    fam = {}
    for c in src:
        o = c.get("originalCardId")
        if o and o in gid and gid[o] != gid[c["id"]]:
            fam.setdefault(gid[o], {gid[o]}).add(gid[c["id"]])
    sig = lambda r: (r[3], r[4], r[5], key(r[6]))
    for s in fam.values():
        for a in s:
            oth = sorted(s - {a}, key=int)
            row[a][9] = ",".join(b for b in oth if sig(row[b]) == sig(row[a]))
            row[a][10] = ",".join(b for b in oth if sig(row[b]) != sig(row[a]))
    rows.sort(key=lambda r: (r[3] or 99, int(r[0])))
    packs = {}
    for c in sorted(src, key=lambda c: (c["categoryId"], c["deckId"])):
        packs.setdefault(re.sub(r"デッキ$", "", c["deck"]["name"]), 1)
    j = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    out = f"""/*
	東方如何月 card data
	source: 如何月ポータル https://witchcraft-ikangetsuportal.com/ （非公式ファンサイト）
	built: {datetime.date.today()} ({len(rows)} cards / {len(src)} arts)
	regenerate: python tools/build_card_info.py cards.json
	東方如何月 © テレピン1000ml　東方Project © 上海アリス幻樂団
*/

const ID = 0;		// 最早收錄版本在ポータル的編號
const NAME = 1;		// 角色名
const SUB = 2;		// 二つ名
const VALUE = 3;	// 數值 1～12；0 = ◯（無番号）
const RACE = 4;		// 種族
const SPELL = 5;	// 攻撃スペル／回避スペル／特殊能力／アイテム／スペルなし
const TEXT = 6;
const MARK = 7;		// 特殊圖示：霊力、蒐集
const CHARS = 8;	// 登場角色，| 分隔
const SAME = 9;		// 效果相同、卡名不同的卡
const REMAKE = 10;	// 效果有改動的原版／重製版

const IMG_BASE = "https://d2p20ymil0ofl3.cloudfront.net/webp/";

const PACK_LIST = {j(list(packs))};

const cardData = [
"""
    out += ",\n".join("\t" + j(r) for r in rows) + "\n];\n\n// 卡號 → [[版本編號（＝圖檔名）, 收錄], ...]，第一個是預設卡圖\nconst ALT_ART = {\n"
    out += ",\n".join("\t" + j(r[0]) + ":" + j(arts[r[0]]) for r in rows) + "\n};\n"
    dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "js", "card_info.js")
    open(dst, "w", encoding="utf-8", newline="\n").write(out)
    print(len(rows), "cards", len(src), "arts", len(packs), "packs")


if __name__ == "__main__":
    main(sys.argv[1])
