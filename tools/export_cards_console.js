/*
	下載卡片資料：用瀏覽器開 https://witchcraft-ikangetsuportal.com/ ，在 Console 貼上執行。
	之後：python tools/build_card_info.py cards.json
*/
fetch("https://7xc4su68qb.execute-api.ap-northeast-1.amazonaws.com/api/cards").then(function(r) { return r.json(); }).then(function(d) {
	var a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: "application/json" }));
	a.download = "cards.json";
	a.click();
	console.log(d.length + " cards");
});
