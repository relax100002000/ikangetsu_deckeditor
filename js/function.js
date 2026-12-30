/*
	東方如何月 Deck Builder
	based on WIXOSS_deckeditor

	①～⑫ 各 1 張；加入同數值的卡會直接替換。牌組結構見 common.js 的 newDeck()
*/

const PAGE_SIZE = 10;

const DECK_LIST_KEY = "IKGDeckNameList";
const DECK_KEY_PREFIX = "IKG_deck_";
const COMMENT_SUFFIX = "_IKGcomment";
const DARK_KEY = "ikg_dark_mode";

var rdeckArr = [];
var page = 0;

var deck = newDeck();

var deckNamelist = [];

var spellobj = null, raceobj = null;

/* ========================================================= */
/*  Init                                                      */
/* ========================================================= */

// function.js is loaded before jQuery, so wait for DOMContentLoaded instead of $(document).ready
window.addEventListener('DOMContentLoaded', function() {
	buildFilterControls();
	buildDeckSlots();
	buildResultSlots();
	buildCharts();
	showInfotable(null);

	document.getElementById('fileinput').addEventListener('change', readSingleFile, false);
	document.getElementById('commentFileinput').addEventListener('change', readSingleCommentFile, false);

	$("#textsearch").keydown(function(event) {
		if(event.keyCode == 13) search();
	});
	$(".filter-select, #onlyOpen, #hideInDeck").change(search);

	onloaddeck();
	showAlldeck();
	search();
	updateDarkModeButton();
	applyDarkModeImages();
});

function hideInfo()
{
	$('#cardinformation').css('visibility', 'hidden');
}

function fillSelect(sel, all, list, labelFn)
{
	var str = "<option value=\"0\">" + all + "</option>";
	for(var i = 0; i < list.length; i++) str += "<option value=\"" + escapeHtml(list[i]) + "\">" + escapeHtml(labelFn ? labelFn(list[i]) : list[i]) + "</option>";
	$(sel).html(str);
}

function buildFilterControls()
{
	var check = function(id, cls, hex, label) {
		return "<input type='checkbox' id='" + id + "' class='" + cls + "' checked><span onclick='clickSpan(this)'>" + (hex ? "<i class='color-chip' style='background:" + hex + "'></i>" : "") + label + " </span>";
	};
	var tools = function(cls) { return "&ensp;<button class='small-btn' onclick=\"setChecks('" + cls + "', true)\">全選</button><button class='small-btn' onclick=\"setChecks('" + cls + "', false)\">全不選</button>"; };
	$("#valueRow").html("數值" + tools("value-check") + "<br>" + CIRCLED.slice(1).concat("◯").map(function(v, i) { return check("v_" + (i + 1) % 13, "value-check", "", v); }).join("&ensp;"));
	$("#spellRow").html(SPELL_LIST.map(function(t, i) { return check("t_" + i, "spell-check", SPELL_HEX[t], t); }).join("&ensp;"));
	$("#raceRow").html("種族" + tools("race-check") + "<br>" + RACE_LIST.map(function(t, i) { return check("r_" + i, "race-check", RACE_HEX[t], t) + (i % 8 == 7 ? "<br>" : "&ensp;"); }).join(""));
	fillSelect("#selectKeyword", "--效果分類--", KEYWORD_NAMES);
	fillSelect("#selectRef", "--效果提到的種族--", RACE_LIST.filter(function(t) { return cardData.some(function(c) { return refRaces(c).indexOf(t) != -1; }); }));
	fillSelect("#selectMark", "--特殊圖示--", MARK_LIST);
	fillSelect("#selectPack", "--收錄--", PACK_LIST);
}

function setChecks(cls, on)
{
	$("." + cls).prop("checked", on);
	if(on) search();
}

/* ========================================================= */
/*  Slots                                                     */
/* ========================================================= */

function buildDeckSlots()
{
	var str = "";
	for(var i = 0; i < DECK_MAX; i++)
	{
		str += "<div class='slot' id='slot_" + i + "'><div class='slot-head'><span class='slot-num' onclick='searchValue(" + (i + 1) + ")' title='只搜尋這個數值'>" + CIRCLED[i + 1] + "</span>" +
			"<button class='jiki-btn' onclick='toggleJiki(" + i + ")'>自機</button></div>" +
			"<img id='main_" + i + "' class='deck-slot' width='143px' height='200px' src='img/empty.jpg' alt='' onmouseover=\"onmouseShow(this, 'deck');\" onclick='delDeck(" + i + ");' oncontextmenu='return false;'></div>" +
			(i == 5 ? "<br>" : "");
	}
	$("#mainZone").html(str);
}

function buildResultSlots()
{
	var i, s0 = "", s1 = "";
	for(i = 0; i < PAGE_SIZE; i++)
	{
		var tag = "<img id=\"rdeck_" + i + "\" class=\"deck-slot\" onmouseover=\"onmouseShow(this, 'search');\" onclick=\"addDeck(this)\" oncontextmenu=\"addDeck(this); return false;\" alt=\"\" height=\"172px\" width=\"123px\" src=\"img/empty.jpg\"> ";
		if(i < PAGE_SIZE / 2) s0 += tag; else s1 += tag;
	}
	$("#resultRow0").html(s0);
	$("#resultRow1").html(s1);
}

/* ========================================================= */
/*  Search                                                    */
/* ========================================================= */

var hayCache = {};
function haystack(c)
{
	return hayCache[c[ID]] = hayCache[c[ID]] || [fullName(c), c[CHARS], c[RACE], c[SPELL], c[MARK], c[TEXT]].join(" ").normalize("NFKC").toLowerCase();
}

function checkedNames(cls, list)
{
	return list.filter(function(x, i) { return $("#" + cls + "_" + i).prop("checked"); });
}

function search(keepPage)
{
	// "..." 內的空白視為同一個關鍵字；-字 = 排除
	var keywords = ($("#textsearch").val().normalize("NFKC").toLowerCase().match(/-?"[^"]+"|[^\s"]+/g) || []).map(function(s) {
		var neg = s.length > 1 && s.charAt(0) == "-";
		return {neg: neg, word: (neg ? s.slice(1) : s).replace(/"/g, "")};
	});
	var values = checkedNames("v", CIRCLED), spells = checkedNames("t", SPELL_LIST), races = checkedNames("r", RACE_LIST);
	var kw = $("#selectKeyword").val(), ref = $("#selectRef").val(), mark = $("#selectMark").val(), pack = $("#selectPack").val();
	var open = $("#onlyOpen").prop("checked") ? openValues(deck) : null, hideInDeck = $("#hideInDeck").prop("checked");

	rdeckArr = cardData.filter(function(c) {
		if(values.indexOf(num(c)) == -1 || spells.indexOf(c[SPELL]) == -1) return false;
		if(c[RACE] ? races.indexOf(c[RACE]) == -1 : races.length < RACE_LIST.length) return false;	// ◯ 沒有種族：種族全選時才列
		if(kw != "0" && keywordsOf(c).indexOf(kw) == -1) return false;
		if(ref != "0" && refRaces(c).indexOf(ref) == -1) return false;
		if(mark != "0" && csvList(c[MARK]).indexOf(mark) == -1) return false;
		if(pack != "0" && !ALT_ART[c[ID]].some(function(v) { return v[1] == pack; })) return false;
		if(open && (isWild(c) ? !open.length : open.indexOf(c[VALUE]) == -1)) return false;
		if(hideInDeck && inDeck(c, deck)) return false;
		var hay = haystack(c);
		return keywords.every(function(k) { return (hay.indexOf(k.word) != -1) != k.neg; });
	});
	// 指定收錄時顯示該收錄的卡圖
	if(pack != "0") rdeckArr = rdeckArr.map(function(c) { return withArt(c, ALT_ART[c[ID]].filter(function(v) { return v[1] == pack; })[0][0]); });

	// cardData 已照數值排；Array.sort 為穩定排序，同值時維持原順序
	var newest = function(c) { return Math.min.apply(null, ALT_ART[c[ID]].map(function(v) { return +v[0]; })); };
	var sorters = {
		"1": function(a, b) { return b[VALUE] - a[VALUE]; },
		"2": function(a, b) { return raceIdx(a) - raceIdx(b); },
		"3": function(a, b) { return spellIdx(a) - spellIdx(b); },
		"4": function(a, b) { return a[NAME].localeCompare(b[NAME], "ja"); },
		"5": function(a, b) { return newest(b) - newest(a); }
	};
	var sorter = sorters[$("#selectSort").val()];
	if(sorter) rdeckArr.sort(sorter);

	if(keepPage !== true) page = 0;
	page = Math.min(page, Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1));
	showrdeck();
}

// 只看某個數值：再點一次恢復全部
function searchValue(v)
{
	var only = $(".value-check:checked").length == 1 && $("#v_" + v).prop("checked");
	$(".value-check").prop("checked", only);
	$("#v_" + v).prop("checked", true);
	search();
}

function checkall()
{
	$("#filterBox input[type=checkbox]").not("#onlyOpen, #hideInDeck").prop("checked", true);
}

function uncheckall()
{
	$("#filterBox input[type=checkbox]").prop("checked", false);
	$("#textsearch").val("");
	$(".filter-select").each(function() { this.selectedIndex = 0; });
}

function clickSpan(x)
{
	var cb = $(x).prev("input");
	cb.prop("checked", cb.attr("type") == "radio" ? true : !cb.prop("checked")).change();
}

function showrdeck()
{
	for(var i = 0; i < PAGE_SIZE; i++)
	{
		var c = rdeckArr[page * PAGE_SIZE + i];
		$("#rdeck_" + i).attr("src", c ? cardImgSrc(c) : "img/empty.jpg").attr("alt", c ? c[ID] : "").toggleClass("used", !!c && inDeck(c, deck));
	}
	applyDarkModeImages();
	$("#totalCard").html(rdeckArr.length);
	$("#pageInput").val(rdeckArr.length ? page + 1 : 0);
	$("#pageMax").text(Math.ceil(rdeckArr.length / PAGE_SIZE));
}

function changePage(x)
{
	var maxPage = Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1);
	if(x == "back") page = (page > 0) ? page - 1 : maxPage;
	else page = (page < maxPage) ? page + 1 : 0;
	showrdeck();
}

function gotoPage(v)
{
	var maxPage = Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1);
	page = Math.max(0, Math.min(maxPage, (parseInt(v, 10) || 1) - 1));
	showrdeck();
}

/* ========================================================= */
/*  Add / Delete                                              */
/* ========================================================= */

var toastTimer = null;
function toast(msg)
{
	var el = document.getElementById("ikgToast");
	if(!el)
	{
		el = document.createElement("div");
		el.id = "ikgToast";
		el.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);background:rgba(40,40,40,0.92);color:#fff;padding:8px 16px;border-radius:8px;z-index:10001;font-size:14px;pointer-events:none;transition:opacity .2s;max-width:80vw;";
		document.body.appendChild(el);
	}
	el.textContent = msg;
	el.style.opacity = "1";
	clearTimeout(toastTimer);
	toastTimer = setTimeout(function(){ el.style.opacity = "0"; }, 2600);
}

function addDeck(x)
{
	var m = x.id && x.id.match(/^rdeck_(\d+)$/);
	var c = m ? rdeckArr[page * PAGE_SIZE + +m[1]] : cardById[x.alt];
	if(c) addRow(pendingArtKey ? withArt(c, pendingArtKey) : c);
}

function addRow(row)
{
	var r = putCard(row, deck);
	toast(r.msg);
	if(r.ok) deckChanged();
}

function toggleJiki(idx)
{
	var c = slotsOf(deck)[idx];
	if(!c) return;
	toggleJikiOf(c, deck);
	showAlldeck();
}

function delDeck(idx)
{
	var c = slotsOf(deck)[idx];
	if(!c) return;
	// ALT＋點牌組的卡：替換這一張的卡圖（不刪除）
	if(window.event && window.event.altKey)
	{
		openArtPicker(cardById[c[ID]]);
		return;
	}
	dropCard(c, deck);
	deckChanged();
}

function deckChanged()
{
	showAlldeck();
	search(true);
}

function cleardeck()
{
	if(!confirm("It will clear current deck. Are you sure?")) return;
	dataInit();
}

function dataInit()
{
	deck = newDeck();
	deckChanged();
}

/* ========================================================= */
/*  Render deck                                               */
/* ========================================================= */

function raceTag(t, n)
{
	return "<i class='tk' style='background:" + (RACE_HEX[t] || "#777") + "'>" + t + (n ? " " + n : "") + "</i>";
}

function showAlldeck()
{
	slotsOf(deck).forEach(function(c, i) {
		$("#main_" + i).attr("src", c ? cardImgSrc(c) : "img/empty.jpg").attr("alt", c ? c[ID] : "");
		var isJiki = !!c && deck.jiki == c[ID];
		$("#slot_" + i).toggleClass("jiki", isJiki).find(".jiki-btn").toggleClass("on", isJiki).css("visibility", c ? "visible" : "hidden");
	});
	$("#mainCount").text(deck.main.length + " / " + DECK_MAX).toggleClass("ok", deck.main.length == DECK_MAX);

	var j = jikiOf(deck);
	$("#jikiInfo").html("<b>自機札</b>　" + (j ? escapeHtml(shortName(j)) + " " + raceTag(j[RACE]) : "<span class='sub-note'>按牌組卡片上方的「自機」標記（可不選）</span>"));
	$("#raceStat").html("<b>種族</b>　" + (breakdown(RACE_LIST, deck.main, RACE).map(function(x) { return raceTag(x[0], x[1]); }).join("") || "<span class='sub-note'>－</span>"));
	$("#deckWarn").html(deckWarnings(deck).map(function(s) { return "⚠ " + escapeHtml(s); }).join("<br>"));

	applyDarkModeImages();
	updatechart();
}

/* ========================================================= */
/*  Charts                                                    */
/* ========================================================= */

function getLegendColor()
{
	return document.body.classList.contains('dark-mode') ? '#e6e6e6' : 'rgb(0, 0, 0)';
}

function makeDoughnut(id, labels, colors)
{
	if(typeof Chart === 'undefined') return null;	// 離線時圖表省略
	return new Chart(document.getElementById(id), {
		type: 'doughnut',
		data: {
			labels: labels,
			datasets: [{ data: labels.map(function(){ return 0; }), backgroundColor: colors, hoverOffset: 4 }]
		},
		options: {
			plugins: {
				legend: { display: true, labels: { color: getLegendColor(), font: { size: 11 }, boxWidth: 12 } }
			}
		}
	});
}

function buildCharts()
{
	spellobj = makeDoughnut('spellChart', [], []);
	raceobj = makeDoughnut('raceChart', [], []);
}

// 只列有張數的項目，圖例才不會擠滿
function setChart(obj, data, map)
{
	obj.data.labels = data.map(function(x) { return x[0]; });
	obj.data.datasets[0].data = data.map(function(x) { return x[1]; });
	obj.data.datasets[0].backgroundColor = data.map(function(x) { return map[x[0]]; });
	obj.update();
}

function updatechart()
{
	if(!spellobj) return;
	setChart(spellobj, breakdown(SPELL_LIST, deck.main, SPELL), SPELL_HEX);
	setChart(raceobj, breakdown(RACE_LIST, deck.main, RACE), RACE_HEX);
}

function updateChartsTheme()
{
	var color = getLegendColor();
	[spellobj, raceobj].forEach(function(obj) {
		if(obj) { obj.options.plugins.legend.labels.color = color; obj.update(); }
	});
}

/* ========================================================= */
/*  Card preview                                              */
/* ========================================================= */

var bigPicLocked = false;
(function setupBigPicAltLock(){
	function setLocked(v) {
		if(v === bigPicLocked) return;
		bigPicLocked = v;
		window.bigPicLocked = v;
		document.body.classList.toggle('bigpic-locked', v);
	}
	function sync(e) { setLocked(!!e.altKey); }
	window.addEventListener('keydown', function(e) {
		if((e.key === 'Alt' || e.keyCode === 18) && !e.ctrlKey && !e.shiftKey && !e.metaKey) e.preventDefault();
		sync(e);
	}, true);
	window.addEventListener('keyup', sync, true);
	window.addEventListener('mousemove', sync, true);
	window.addEventListener('mouseover', sync, true);
	window.addEventListener('mousedown', sync, true);
	window.addEventListener('blur', function() { setLocked(false); });
})();

function setBigPic(card)
{
	$("#big_pic").attr("src", cardImgSrc(card)).attr("alt", card[ID]);
}

function onmouseShow(x, source)
{
	if(bigPicLocked) return;
	// 空白欄位：不影響目前預覽
	if(!x.alt) return;

	if(source == 'search') $('#cardinformation').css('margin', '150px 0px 0px 40px');
	else $('#cardinformation').css('margin', '150px 0px 0px 960px');

	// 牌組的卡、指定收錄的搜尋結果：顯示該版本的卡圖
	var m = x.id.match(/^(main|rdeck)_(\d+)$/), c = null;
	if(m) c = m[1] == "main" ? slotsOf(deck)[+m[2]] : rdeckArr[page * PAGE_SIZE + +m[2]];
	c = c || cardById[x.alt];
	bigPicSource = source;

	$("#cardinformation").css("visibility", "visible");
	setBigPic(c);
	showInfotable(c);
}

function infoRow(label, value)
{
	return "<tr><td class='label'>" + label + "</td><td>" + value + "</td></tr>";
}

function chip(color, text)
{
	return "<i class='color-chip' style='background:" + color + "'></i>" + escapeHtml(text);
}

function showInfotable(c)
{
	var str = "";
	if(!c)
	{
		$("#infoTable").html(infoRow("卡名", "") + infoRow("種族", "") + infoRow("種類", ""));
		return;
	}

	var arts = ALT_ART[c[ID]];
	str += infoRow("數值", "<b style='font-size:22px'>" + num(c) + "</b>" + (c[VALUE] >= 10 ? "　<span class='sub-note'>弾幕</span>" : ""));
	str += infoRow("卡名", "<span class='sub-note'>《" + escapeHtml(c[SUB]) + "》</span><br><b>" + escapeHtml(c[NAME]) + "</b>");
	if(c[RACE]) str += infoRow("種族", chip(RACE_HEX[c[RACE]], c[RACE]) + (c[MARK] ? "　＋" + escapeHtml(csvList(c[MARK]).join("、")) : ""));
	str += infoRow("種類", chip(SPELL_HEX[c[SPELL]], c[SPELL]));
	str += infoRow("卡圖", escapeHtml(artRow(c)[1]) + (arts.length > 1 ? "　<span class='sub-note'>（點卡圖：共 " + arts.length + " 種）</span>" : ""));

	str += "<tr><td colspan='2' style='line-height:1.7;'>" + formatText(c[TEXT]) + "</td></tr>";
	var names = function(s) { return csvList(s).map(function(id) { return escapeHtml(fullName(cardById[id])); }).join("<br>"); };
	if(c[SAME]) str += infoRow("同效果", names(c[SAME]));
	if(c[REMAKE]) str += infoRow("原版／重製", names(c[REMAKE]) + "<br><span class='sub-note'>（效果不同）</span>");

	var comment = "";
	try { comment = localStorage.getItem(c[ID] + COMMENT_SUFFIX) || ""; } catch(e) {}
	str += "<tr><td colspan='2'><textarea id='comment' placeholder='Comment' style='width: 270px; height: 40px; resize: vertical; vertical-align: middle;'>" + escapeHtml(comment) + "</textarea>" +
		"<button style='vertical-align: middle; margin-left: 6px;' onclick=\"setComment('" + c[ID] + "')\">更新</button>" +
		"<span id='commentMsg' style='font-size: 12px; color: #2e7d32; margin: 0 0 0 6px;'></span></td></tr>";

	$("#infoTable").html(str);
}

function setComment(id)
{
	try {
		var v = $("#comment").val();
		if(v != "") localStorage.setItem(id + COMMENT_SUFFIX, v);
		else localStorage.removeItem(id + COMMENT_SUFFIX);
		$("#commentMsg").text(v != "" ? "已儲存" : "已刪除");
	} catch(e) {
		$("#commentMsg").text("Failed");
	}
}

/* ========================================================= */
/*  Popup windows                                             */
/* ========================================================= */

function showPopup(containerId)
{
	var el = document.getElementById(containerId);
	el.style.display = "block";
	window.onmousedown = function(e) {
		if(e.target == el) el.style.display = "none";
	};
}

function openWindow(x)
{
	if(x == "view")
	{
		showDeckView();
		showPopup("window-container");
	}
	else
	{
		showList();
		showPopup("window-container-list");
	}
}

function viewRow(title, arr, w, h)
{
	var s = "<div class='view-row'><span class='view-title'>" + title + " (" + arr.length + ")</span>";
	for(var i = 0; i < arr.length; i++)
	{
		s += "<img width='" + w + "px' height='" + h + "px' src='" + cardImgSrc(arr[i]) + "' alt='' title='" + escapeHtml(fullName(arr[i])) + "'>";
	}
	return s + "</div>";
}

function showDeckView()
{
	var str = "";
	var title = $("#selectDeck").val() || "";
	if(title) str += "<div style='font-size:20px;font-weight:bold;margin-bottom:8px;'>" + escapeHtml(title) + "</div>";
	var j = jikiOf(deck), rows = slotsOf(deck).filter(function(c) { return c; });
	if(j) str += "<div style='margin-bottom:8px;'>自機札：<b>" + escapeHtml(fullName(j)) + "</b></div>";
	str += viewRow("デッキ", rows, 172, 240);
	$("#deckView").html(str);
}

function showList()
{
	$("#decklist").html("<button class='small-btn' onclick='copyTextList(this);'>複製文字牌表</button><br><br><table>" + slotsOf(deck).map(function(c, i) {
		if(!c) return "<tr><td style='width: 40px;'>" + CIRCLED[i + 1] + "</td><td colspan='4' class='sub-note'>（未放入）</td></tr>";
		return "<tr><td style='width: 40px;'>" + num(c) + "</td><td style='width: 420px;'><span class='sub-note' style='margin:0;'>《" + escapeHtml(c[SUB]) + "》</span>" + escapeHtml(c[NAME]) + "</td><td style='width: 90px;'>" + escapeHtml(c[RACE]) + "</td><td style='width: 120px;'>" + escapeHtml(c[SPELL]) + "</td><td>" + (deck.jiki == c[ID] ? "★ 自機" : "") + "</td></tr>";
	}).join("") + "</table>");
}

function copyTextList(btn)
{
	var ta = document.createElement("textarea");
	ta.value = buildTextList(deck);
	btn.parentNode.appendChild(ta);
	ta.select();
	document.execCommand("copy");
	ta.parentNode.removeChild(ta);
	btn.textContent = "已複製";
}

/* ========================================================= */
/*  Deck code / save / load                                   */
/* ========================================================= */

function buildCode() { return buildDeckCode(deck); }

function applyCode(text)
{
	var r = parseCode(text);
	deck = {main: r.main, jiki: r.jiki};
	deckChanged();
	var msg = loadMessage(r);
	if(msg) toast(msg);
	return r;
}

function openCodeWindow()
{
	$("#textCode").val(buildCode());
	$("#deckTitle").val($("#selectDeck").val() || $("#deckTitle").val() || "Simple Deck");
	$("#deckStr").html("&emsp;");
	showPopup("window-container-code");
}

function loadFromCode()
{
	var r = applyCode($("#textCode").val());
	$("#deckStr").text("Deck code loaded. " + loadMessage(r));
}

function downloadDeck()
{
	var content = buildCode();
	$("#textCode").val(content);
	var blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', ($("#deckTitle").val() || "deck") + ".csv");
	a.click();
}

function readSingleFile(evt)
{
	var f = evt.target.files[0];
	if(!f) { alert("Failed to load file"); return; }
	$("#deckTitle").val(f.name.replace(/\.(csv|txt|json)$/i, ""));
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCode").val(e.target.result);
		applyCode(e.target.result);
		$("#deckStr").html("Deck file loaded.");
	};
	r.readAsText(f);
	$("#fileinput").val("");
}

function copyClipboard()
{
	var t = document.querySelector('#textCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#deckStr").html("Deck code copied!");
}

function saveDeckNameList()
{
	try { localStorage.setItem(DECK_LIST_KEY, JSON.stringify(deckNamelist)); } catch(e) {}
}

function onloaddeck()
{
	try {
		deckNamelist = JSON.parse(localStorage.getItem(DECK_LIST_KEY)) || [];
	} catch(e) {
		deckNamelist = [];
	}
	updateDecklist("");
}

function updateDecklist(select)
{
	var str = "<option value=''>--Select Deck--</option>";
	for(var i = 0; i < deckNamelist.length; i++)
	{
		var n = escapeHtml(deckNamelist[i]);
		str += "<option value='" + n + "'" + (select == deckNamelist[i] ? " selected" : "") + ">" + n + "</option>";
	}
	$("#selectDeck").html(str);
}

function selectDeck()
{
	var name = $("#selectDeck").val();
	if(!name) { dataInit(); return; }
	var code = "";
	try { code = localStorage.getItem(DECK_KEY_PREFIX + name) || ""; } catch(e) {}
	applyCode(code);
}

function addDecklist()
{
	var title = $.trim($("#deckTitle").val());
	if(title == "") { alert("Do not set empty string as title."); return; }

	var exists = deckNamelist.indexOf(title) != -1;
	if(exists && !confirm("Deck exist. Do you want to overwrite it?")) return;

	applyCode($("#textCode").val());
	try { localStorage.setItem(DECK_KEY_PREFIX + title, buildCode()); } catch(e) { alert("Failed to save deck."); return; }
	if(!exists) deckNamelist.push(title);
	saveDeckNameList();
	updateDecklist(title);
	$("#deckStr").html("Deck has been added.");
}

function deletedecklist()
{
	var name = $("#selectDeck").val();
	if(!name) return;
	if(!confirm("It will delete this deck. Are you sure?")) return;
	try { localStorage.removeItem(DECK_KEY_PREFIX + name); } catch(e) {}
	var idx = deckNamelist.indexOf(name);
	if(idx != -1) deckNamelist.splice(idx, 1);
	saveDeckNameList();
	updateDecklist("");
	dataInit();
}

function resetAllDecks()
{
	if(!confirm("Delete ALL saved decks? This cannot be undone.")) return;
	for(var i = 0; i < deckNamelist.length; i++)
	{
		try { localStorage.removeItem(DECK_KEY_PREFIX + deckNamelist[i]); } catch(e) {}
	}
	deckNamelist = [];
	saveDeckNameList();
	updateDecklist("");
	$("#deckStr").html("All saved decks were deleted.");
}

/* ========================================================= */
/*  Comment manager                                           */
/* ========================================================= */

function collectCurrentComments()
{
	var obj = {};
	try {
		for(var i = 0; i < localStorage.length; i++)
		{
			var k = localStorage.key(i);
			if(k && k.length > COMMENT_SUFFIX.length && k.slice(-COMMENT_SUFFIX.length) == COMMENT_SUFFIX)
			{
				obj[k.slice(0, -COMMENT_SUFFIX.length)] = localStorage.getItem(k);
			}
		}
	} catch(e) {}
	return obj;
}

function openCommentManager()
{
	$("#textCommentCode").val(JSON.stringify(collectCurrentComments(), null, 2));
	$("#commentStr").html("&emsp;");
	showPopup("window-container-comment");
}

function applyCommentText()
{
	var obj;
	try { obj = JSON.parse($("#textCommentCode").val()); } catch(e) { $("#commentStr").html("Invalid JSON."); return; }
	var n = 0;
	for(var k in obj)
	{
		if(!cardById[k]) continue;
		try {
			if(obj[k]) localStorage.setItem(k + COMMENT_SUFFIX, String(obj[k]));
			else localStorage.removeItem(k + COMMENT_SUFFIX);
			n++;
		} catch(e) {}
	}
	$("#commentStr").html(n + " comment(s) applied.");
}

function downloadCommentBlob()
{
	var content = JSON.stringify(collectCurrentComments(), null, 2);
	var blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', "ikangetsu_comment.json");
	a.click();
}

function copyCommentClipboard()
{
	var t = document.querySelector('#textCommentCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#commentStr").html("Comment copied!");
}

function readSingleCommentFile(evt)
{
	var f = evt.target.files[0];
	if(!f) return;
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCommentCode").val(e.target.result);
		applyCommentText();
	};
	r.readAsText(f);
	$("#commentFileinput").val("");
}

function resetAllComments()
{
	if(!confirm("Delete ALL comments? This cannot be undone.")) return;
	var obj = collectCurrentComments();
	for(var k in obj)
	{
		try { localStorage.removeItem(k + COMMENT_SUFFIX); } catch(e) {}
	}
	$("#textCommentCode").val("{}");
	$("#commentStr").html("All comments were deleted.");
}

/* ========================================================= */
/*  Dark mode                                                 */
/* ========================================================= */

function updateDarkModeButton()
{
	var btn = document.getElementById('darkModeToggle');
	if(btn) btn.textContent = document.body.classList.contains('dark-mode') ? '☀ Light' : '🌙 Dark';
}

function swapImageForDarkMode(img, isDark)
{
	var src = img.getAttribute('src');
	if(!src || src.indexOf("img/") != 0) return;
	var pairs = [["empty.jpg", "empty_black.jpg"], ["cancel_icon.png", "cancel_icon_black.png"], ["larrow.png", "larrow_black.png"], ["rarrow.png", "rarrow_black.png"]];
	for(var i = 0; i < pairs.length; i++)
	{
		if(isDark && src == "img/" + pairs[i][0]) { img.setAttribute('src', "img/" + pairs[i][1]); return; }
		if(!isDark && src == "img/" + pairs[i][1]) { img.setAttribute('src', "img/" + pairs[i][0]); return; }
	}
}

function applyDarkModeImages()
{
	var isDark = document.body.classList.contains('dark-mode');
	var imgs = document.getElementsByTagName('img');
	for(var i = 0; i < imgs.length; i++) swapImageForDarkMode(imgs[i], isDark);
}

function toggleDarkMode()
{
	document.body.classList.toggle('dark-mode');
	var isDark = document.body.classList.contains('dark-mode');
	try { localStorage.setItem(DARK_KEY, isDark ? '1' : '0'); } catch(e) {}
	updateDarkModeButton();
	updateChartsTheme();
	applyDarkModeImages();
}

/* ========================================================= */
/*  About                                                     */
/* ========================================================= */

function showVersion()
{
	var str = "";
	str += "東方如何月 Deck Builder\n";
	str += "(based on WIXOSS_deckeditor by ZZZ)\n";
	str += "\n";
	str += "20261230 v1.00\n";
	str += "1.First release.\n";
	str += "2.收錄 " + cardData.length + " 種卡、" + Object.keys(artToId).length + " 張卡圖\n";
	str += "3.search/index.html：卡片搜尋＋組牌 (可安裝成 App)，牌組與本頁共用\n";
	str += "\n";
	str += "卡片資料／卡圖: 如何月ポータル\n";
	str += "東方如何月 (C) テレピン1000ml　東方Project (C) 上海アリス幻樂団\n";

	alert(str);
}

/* ========================================================= */
/*  卡圖切換: ALT_ART                                          */
/* ========================================================= */
/* 牌組列是 cardData 的複本：ART 欄記版本編號。
 * 存檔／Deck Code 寫版本編號，註解以卡號存取。 */
function cardArts(card)
{
	return ALT_ART[card[ID]].map(function(a) { return {key: a[0], src: cardImgSrc(withArt(cardById[card[ID]], a[0])), label: a[1]}; });
}

var bigPicSource = "";

function onBigPicClick(x)
{
	var c = x && x.alt ? cardById[x.alt] : null;
	if(!c) return;
	if(bigPicSource != "deck" && ALT_ART[c[ID]].length <= 1) { addDeck({alt: x.alt}); return; }
	openArtPicker(c);
}

// 已在牌組裡就替換卡圖，不在就以選的卡圖加入
function openArtPicker(card)
{
	closeArtPicker();
	var idx = -1;
	deck.main.forEach(function(r, i) { if(r[ID] == card[ID]) idx = i; });
	var arts = cardArts(card), current = idx != -1 ? deckCardId(deck.main[idx]) : "";
	var ov = document.createElement("div");
	ov.id = "artPicker";
	ov.setAttribute("style", "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.9);display:flex;flex-direction:column;align-items:center;padding:16px;box-sizing:border-box;");
	ov.innerHTML = '<div style="width:100%;max-width:1100px;display:flex;align-items:center;gap:12px;color:#fff;margin-bottom:10px;">' +
		'<b style="font-size:18px;flex:1;color:#fff;">' + escapeHtml(fullName(card)) + '　共 ' + arts.length + ' 種卡圖</b>' +
		'<button type="button" id="artPickerClose" style="font-size:16px;height:auto;padding:4px 14px;">✕</button></div>' +
		'<div style="color:#ddd;font-size:13px;width:100%;max-width:1100px;margin-bottom:8px;">' + (idx != -1 ? '點選卡圖即替換牌組裡的這張卡。' : '點選卡圖即以該卡圖加入牌組。') + '點背景或按 Esc 關閉。卡面文字可能是舊版，效果以資料表為準。</div>' +
		'<div style="width:100%;max-width:1100px;flex:1;overflow:auto;display:flex;flex-wrap:wrap;gap:14px;align-content:start;">' +
		arts.map(function(a) {
			return '<div class="artPickerItem" data-art="' + escapeHtml(a.key) + '" style="cursor:pointer;background:#222;border-radius:8px;padding:6px;text-align:center;width:min(332px,44vw);box-sizing:border-box;' + (a.key == current ? 'outline:3px solid #f0c040;outline-offset:-3px;' : '') + '">' +
				'<img src="' + escapeHtml(a.src) + '" alt="" style="width:100%;border-radius:12px;display:block;box-sizing:border-box;">' +
				'<div style="color:#fff;font-size:13px;margin-top:4px;">' + escapeHtml(a.label) + (a.key == current ? '（目前）' : '') + '</div></div>';
		}).join("") + '</div>';
	document.body.appendChild(ov);
	ov.addEventListener("click", function(e) {
		if(e.target === ov || e.target.id == "artPickerClose") { closeArtPicker(); return; }
		var item = e.target.closest(".artPickerItem");
		if(!item) return;
		var key = item.getAttribute("data-art");
		if(idx != -1) { deck.main[idx] = withArt(card, key); showAlldeck(); }
		else
		{
			pendingArtKey = key;
			try { addDeck({alt: card[ID]}); } finally { pendingArtKey = null; }
		}
		closeArtPicker();
	});
	document.addEventListener("keydown", artPickerKey);
}

var pendingArtKey = null;

function artPickerKey(e) { if(e.key == "Escape") closeArtPicker(); }

function closeArtPicker()
{
	var ov = document.getElementById("artPicker");
	if(ov) ov.parentNode.removeChild(ov);
	document.removeEventListener("keydown", artPickerKey);
}
