/*
	index.html 與 search/index.html 共用：常數、卡片索引、卡圖、構築規則、Deck Code 解析
	(先載入 card_info.js 再載入本檔)
*/

const DECK_MAX = 12;
const CIRCLED = ["◯", "①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫"];

const SPELL_LIST = ["攻撃スペル", "回避スペル", "特殊能力", "アイテム", "スペルなし"];
const SPELL_ZH = { "攻撃スペル": "攻擊", "回避スペル": "迴避", "特殊能力": "特殊能力", "アイテム": "道具", "スペルなし": "無スペル" };
const SPELL_HEX = { "攻撃スペル": "#d8432f", "回避スペル": "#4a57b8", "特殊能力": "#b8923a", "アイテム": "#8e44ad", "スペルなし": "#3f8f5b" };
const RACE_LIST = ["人間", "巫女", "魔術師", "仙人", "科学者", "星操術", "妖怪", "妖獣", "妖精", "鬼", "天狗", "悪魔", "幽霊", "神", "月の民", "玉兎", "付喪神", "人形", "蟲", "魔界", "封獣", "発狂"];
const RACE_HEX = {
	"人間": "#e8892b", "巫女": "#c9536b", "魔術師": "#8e3a6e", "仙人": "#6b7a3a", "科学者": "#5c7f92", "星操術": "#2c3566",
	"妖怪": "#4a4a4a", "妖獣": "#c9a21c", "妖精": "#4fa3c7", "鬼": "#c4502f", "天狗": "#7a5230", "悪魔": "#8f1d22",
	"幽霊": "#7c93b5", "神": "#b98a4a", "月の民": "#6a5fae", "玉兎": "#d889ad", "付喪神": "#d07f8f", "人形": "#c2a06a",
	"蟲": "#3f8f5b", "魔界": "#5a3a78", "封獣": "#d1592a", "発狂": "#3a2a4a"
};
const MARK_LIST = ["霊力", "蒐集"];

// 效果分類：[名稱, 正規式, 比對範圍 (效＝効果欄、代＝代償欄、全＝全文)]；依文字自動判斷，可能有遺漏
const KEYWORD_LIST = [
	["確定撃破（無視數值）", /数値に関係なく撃破/, "効"],
	["再攻擊", /もう(一|1|１)度攻撃/, "効"],
	["弾幕攻擊", /弾幕攻撃(を行う|を行える|扱い)/, "効"],
	["改變數值", /として扱う|数値.{0,40}(同じ|加算|減算|変更|にする)|同じ数値|合計値を/, "効"],
	["從捨て札回收", /捨て札.{0,60}手札に(加え|戻)/, "効"],
	["札回到手札", /(この札|守護札|守護エリア|フィールド).{0,45}手札に(戻|加え)/, "効"],
	["移動自己的自機", /自分の?自機札を.{0,24}エリアに(配置|移動)|移動することができる/, "効"],
	["移動對手的自機", /相手の?自機札を.{0,24}エリアに(配置|移動)/, "効"],
	["更換自機", /自機として扱う|自機札.{0,14}入れ替え/, "効"],
	["翻成表向き", /表向きに(し|する|でき)|表裏を変更/, "効"],
	["翻成裏向き", /裏向きに(し|する|でき)|表裏を変更/, "効"],
	["對手的札送捨て札", /(相手|お互い).{0,40}捨て札に送/, "効"],
	["干涉對手捨て札", /相手の?捨て札/, "効"],
	["封スペル", /スペル.{0,8}発動できない|スペル.{0,12}無効/, "効"],
	["封弾幕", /弾幕攻撃を(行え|行わ)ない/, "効"],
	["複製スペル", /同じ.{0,8}効果を得る|スペル効果として使用/, "効"],
	["調整守護配置", /(守護エリア|その場|位置|配置).{0,30}(配置|変更|留まる|移動|入れ替え)/, "効"],
	["確認／公開", /公開|確認/, "効"],
	["勝利效果", /ゲームに勝利/, "効"],
	["代償：捨手札", /手札.{0,45}捨て札に送/, "代"],
	["代償：公開手札", /公開/, "代"],
	["代償：數值下降", /として扱う/, "代"]
];
const NO_COST = "無條件・無代償";
const KEYWORD_NAMES = KEYWORD_LIST.map(function(k) { return k[0]; }).concat([NO_COST]);

var cardById = {};		// 卡號 → cardData 列
var cardByName = {};	// 數值＋二つ名＋角色名 → 列
var artToId = {};		// 版本編號 → 卡號
const ART = 11;			// 牌組列才有：所選版本的編號

(function() {
	cardData.forEach(function(c) {
		cardById[c[ID]] = c;
		cardByName[c[VALUE] + "|" + nameKey(c[SUB] + c[NAME])] = c;
		ALT_ART[c[ID]].forEach(function(v) { artToId[v[0]] = c[ID]; });
	});
})();

function escapeHtml(s)
{
	return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function nameKey(s) { return String(s).normalize("NFKC").toLowerCase().replace(/[\s・･《》『』]/g, ""); }
function splitBar(s) { return s ? s.split("|") : []; }
function csvList(s) { return s ? s.split(",") : []; }
function num(c) { return CIRCLED[c[VALUE]]; }
function shortName(c) { return num(c) + c[NAME]; }						// ①ルーミア
function fullName(c) { return num(c) + "《" + c[SUB] + "》" + c[NAME]; }	// ①《宵闇の妖怪》ルーミア
function isWild(c) { return c[VALUE] === 0; }							// ◯（無番号）

// 欄位拆解：{条件, 代償, 効果, ...}
function sections(c)
{
	if(c._sec) return c._sec;
	var o = {}, cur = "";
	c[TEXT].split("\n").forEach(function(l) {
		var m = l.match(/^(条件|代償|効果|使用|状態|特別ルール)：(.*)$/);
		if(m && !(m[1] in o)) { cur = m[1]; o[cur] = m[2]; } else o[cur] = (o[cur] || "") + l;
	});
	return c._sec = o;
}

function keywordsOf(c)
{
	if(c._kw) return c._kw;
	var s = sections(c), eff = s["効果"] || "", cost = s["代償"] || "";
	var out = KEYWORD_LIST.filter(function(k) { return k[1].test(k[2] == "代" ? cost : eff); }).map(function(k) { return k[0]; });
	if(eff && !s["条件"] && !cost && (c[SPELL] == "攻撃スペル" || c[SPELL] == "回避スペル")) out.push(NO_COST);
	return c._kw = out;
}

// 效果文字提到的種族
function refRaces(c)
{
	return c._ref = c._ref || RACE_LIST.filter(function(r) { return new RegExp(r + "(?=札|・|：|と|が存在)").test(c[TEXT]); });
}

/* ========================================================= */
/*  Card image (text placeholder when the image cannot load)  */
/* ========================================================= */

var placeholderCache = {};
var failedSrc = {};
var srcCard = {};	// 圖片網址 → 卡 (讀取失敗時做文字卡用)

function artRow(card)
{
	var v = ALT_ART[card[ID]];
	for(var i = 0; i < v.length; i++) if(v[i][0] == card[ART]) return v[i];
	return v[0];
}

function cardImgSrc(card)
{
	if(!card) return "img/empty.jpg";
	var src = IMG_BASE + artRow(card)[0] + ".webp";
	srcCard[src] = card;
	return failedSrc[src] ? makePlaceholder(card) : src;
}

document.addEventListener('error', function(e) {
	var img = e.target;
	if(!img || img.tagName !== 'IMG') return;
	var src = img.getAttribute('src') || "";
	if(src.indexOf(IMG_BASE) != 0 || !srcCard[src]) return;
	failedSrc[src] = true;
	img.setAttribute('src', makePlaceholder(srcCard[src]));
}, true);

function makePlaceholder(card)
{
	if(placeholderCache[card[ID]]) return placeholderCache[card[ID]];
	var t = function(x, y, fs, fill, s, anchor) { return "<text x='" + x + "' y='" + y + "' font-size='" + fs + "' font-family='sans-serif' font-weight='bold' text-anchor='" + (anchor || "middle") + "' fill='" + fill + "'>" + escapeHtml(s) + "</text>"; };
	var fit = function(s, max, w) { return Math.min(max, Math.floor(w / Math.max(1, s.length))); };
	var lines = [];
	card[TEXT].split("\n").forEach(function(l) { lines = lines.concat(l.match(/.{1,19}/g) || []); });
	var hex = RACE_HEX[card[RACE]] || "#777";
	var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='645' height='900' viewBox='0 0 645 900'>" +
		"<rect width='645' height='900' rx='30' fill='#111'/><rect x='14' y='14' width='617' height='872' rx='22' fill='" + hex + "'/>" +
		"<rect x='40' y='150' width='565' height='710' rx='14' fill='#fffdf8'/>" +
		t(95, 118, 100, "#fff", card[VALUE] || "◯") +
		t(395, 68, fit(card[SUB], 30, 440), "#fff", card[SUB]) + t(395, 122, fit(card[NAME], 46, 440), "#fff", card[NAME]) +
		t(60, 205, 38, SPELL_HEX[card[SPELL]], card[SPELL], "start") + t(585, 205, 34, "#444", card[RACE] + (card[MARK] ? "・" + card[MARK] : ""), "end");
	lines.slice(0, 18).forEach(function(l, i) { svg += t(60, 255 + i * 34, 27, "#222", l, "start"); });
	return placeholderCache[card[ID]] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg + "</svg>");
}

/* ========================================================= */
/*  構築規則                                                   */
/* ========================================================= */
/* ①～⑫ 各 1 張，共 12 張；對戰開始時從中選 1 張當自機札。
 * ◯（無番号）可當任一數值，自動填在空缺的數值（公式大會不能用）。
 *
 * deck = {main: [卡片列], jiki: 自機札的卡號 或 ""} */

function newDeck() { return {main: [], jiki: ""}; }

function inDeck(c, deck) { return deck.main.some(function(r) { return r[ID] == c[ID]; }); }
function cardAt(v, deck) { return deck.main.filter(function(r) { return r[VALUE] == v; })[0]; }

// 12 格：slots[0] = ① … slots[11] = ⑫；◯ 放在第一個空缺
function slotsOf(deck)
{
	var s = [];
	for(var v = 1; v <= DECK_MAX; v++) s.push(cardAt(v, deck) || null);
	deck.main.filter(isWild).forEach(function(w) { var i = s.indexOf(null); if(i != -1) s[i] = w; });
	return s;
}

function openValues(deck)
{
	var out = [];
	slotsOf(deck).forEach(function(c, i) { if(!c) out.push(i + 1); });
	return out;
}

// 加卡：同數值已有別張就替換。回傳 {ok, msg}
function putCard(row, deck)
{
	if(inDeck(row, deck)) return {ok: false, msg: shortName(row) + " 已在牌組中"};
	var old = isWild(row) ? deck.main.filter(isWild)[0] : cardAt(row[VALUE], deck);
	if(!old && deck.main.length >= DECK_MAX)
	{
		if(isWild(row)) return {ok: false, msg: "①～⑫ 都已放滿，請先移除要用◯代替的數值"};
		old = deck.main.filter(isWild)[0];	// 滿 12 張又缺這個數值：目前由◯代替
	}
	if(old) dropCard(old, deck);
	deck.main.push(row);
	sortDeckRows(deck);
	return {ok: true, msg: old ? "替換：" + shortName(old) + " → " + shortName(row) : "已加入：" + shortName(row)};
}

function dropCard(c, deck)
{
	deck.main = deck.main.filter(function(r) { return r[ID] != c[ID]; });
	if(deck.jiki == c[ID]) deck.jiki = "";
}

function jikiOf(deck) { return deck.main.filter(function(r) { return r[ID] == deck.jiki; })[0] || null; }
function toggleJikiOf(c, deck) { deck.jiki = deck.jiki == c[ID] ? "" : c[ID]; }

function deckWarnings(deck)
{
	var w = [], open = openValues(deck);
	if(!deck.main.length) return w;
	if(open.length) w.push("缺少數值：" + open.map(function(v) { return CIRCLED[v]; }).join(" "));
	deck.main.filter(isWild).forEach(function(c) { w.push(shortName(c) + "：公式大會不能使用（目前代替 " + CIRCLED[slotsOf(deck).indexOf(c) + 1] + "）"); });
	return w;
}

/* ========================================================= */
/*  Sort / count                                              */
/* ========================================================= */

function spellIdx(c) { return SPELL_LIST.indexOf(c[SPELL]); }
function raceIdx(c) { var i = RACE_LIST.indexOf(c[RACE]); return i == -1 ? 99 : i; }
function sortDeckRows(deck) { deck.main.sort(function(a, b) { return (a[VALUE] || 99) - (b[VALUE] || 99); }); }

// [[名稱, 張數], ...]，多→少，0 張不列
function breakdown(list, arr, col)
{
	return list.map(function(t) { return [t, arr.filter(function(c) { return c[col] == t; }).length]; }).filter(function(x) { return x[1]; }).sort(function(a, b) { return b[1] - a[1]; });
}

/* ========================================================= */
/*  效果文字                                                   */
/* ========================================================= */

function formatText(t)
{
	if(!t) return "<span class='sub-note'>（無效果）</span>";
	return escapeHtml(t).replace(/^(条件|代償|効果|使用|状態|特別ルール)：/gm, function(m, k) { return "<b class='sec sec-" + ({ "条件": "cond", "代償": "cost", "使用": "use", "状態": "state" }[k] || "eff") + "'>" + k + "</b> "; }).replace(/\n/g, "<br>");
}

/* ========================================================= */
/*  Deck Code                                                 */
/* ========================================================= */

/* deck,515,2,517,...   版本編號（決定卡圖），順序不拘
 * jiki,517             自機札
 * 也接受每行一張的文字：⑥《楽園の巫女》博麗霊夢、『⑥《楽園の巫女》博麗霊夢』、6 博麗霊夢（同數值只有一張同名時）
 * 前面有 ★ 或後面有（自機）＝自機札 */
function parseCode(text)
{
	var r = newDeck(); r.unknown = []; r.dropped = [];
	var jiki = "";
	var put = function(c) {
		var clash = inDeck(c, r) || (isWild(c) ? r.main.some(isWild) : cardAt(c[VALUE], r)) || r.main.length >= DECK_MAX;
		if(clash) { r.dropped.push(shortName(c)); return; }
		r.main.push(c);
	};
	String(text || "").replace(/\r/g, "").split("\n").forEach(function(line) {
		line = line.trim();
		if(!line) return;
		var m = line.match(/^(deck|jiki)\s*,?(.*)$/i);
		if(m || /^\d+(\s*,\s*\d+)+$/.test(line))
		{
			(m ? m[2] : line).split(",").forEach(function(id) {
				id = id.trim();
				if(!id) return;
				var c = artToId[id] ? withArt(cardById[artToId[id]], id) : null;
				if(!c) r.unknown.push(id);
				else if(m && m[1].toLowerCase() == "jiki") jiki = c[ID];
				else put(c);
			});
			return;
		}
		var star = /^★|[（(]自機[）)]\s*$/.test(line);
		var c = findByText(line.replace(/^★\s*/, "").replace(/[（(]自機[）)]\s*$/, ""));
		if(!c) { if(!/^(東方如何月|自機札?|デッキ|牌組)[：:\s（(\d]*/.test(line)) r.unknown.push(line); return; }
		put(c);
		if(star) jiki = c[ID];
	});
	if(jiki && cardById[jiki] && inDeck(cardById[jiki], r)) r.jiki = jiki;
	sortDeckRows(r);
	return r;
}

function findByText(s)
{
	s = s.replace(/[『』]/g, "").trim();
	var v = CIRCLED.indexOf(s.charAt(0)), rest = s;
	if(v >= 0) rest = s.slice(1);
	else { var m = s.normalize("NFKC").match(/^(\d{1,2})[\s.:、]*(.+)$/); if(!m) return null; v = +m[1]; rest = m[2]; }
	var k = nameKey(rest), hit = cardByName[v + "|" + k];
	if(hit) return hit;
	var same = cardData.filter(function(c) { return c[VALUE] == v && nameKey(c[NAME]) == k; });
	return same.length == 1 ? same[0] : null;
}

function withArt(card, key)
{
	if(!card || !key || artToId[key] != card[ID]) return card;
	var c = cardById[card[ID]];
	if(key == ALT_ART[c[ID]][0][0]) return c;
	c = c.slice(0, ART);
	c[ART] = key;
	return c;
}

function deckCardId(row) { return artRow(row)[0]; }

function buildDeckCode(deck)
{
	var j = jikiOf(deck);
	return "deck," + deck.main.map(deckCardId).join(",") + (j ? "\njiki," + deckCardId(j) : "");
}

// 文字牌表（Load code 讀得回來）
function buildTextList(deck)
{
	return deck.main.map(function(c) { return fullName(c) + (deck.jiki == c[ID] ? "（自機）" : ""); }).join("\n");
}

function loadMessage(r)
{
	var few = function(a) { return a.slice(0, 5).join("、") + (a.length > 5 ? " …等 " + a.length + " 筆" : ""); };
	return [r.unknown.length ? "找不到的卡：" + few(r.unknown) : "", r.dropped.length ? "數值重複而略過：" + few(r.dropped) : ""].filter(function(s) { return s; }).join("／");
}
