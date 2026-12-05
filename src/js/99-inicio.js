/* PhotoView · Início */
/* ---------- início ---------- */
Theme.init();
$("#pPlay").innerHTML = ic("play") + "Reproduzir";
TripVideo.btn();
$("#shPlay").innerHTML = ic("pause") + "Pausar";
langSync();
if (LANG === "en") translateDOM(document.body);
Show.muteBtn();
updSel();
PWA.init();
if (typeof d3 === "undefined" || typeof exifr === "undefined") {
  document.querySelector("main").insertAdjacentHTML("afterbegin", emptyHTML("wifi-off", "As bibliotecas da página não carregaram", "Verifique a internet e recarregue a página."));
} else {
  Scrub.init();
  Intro.render();
  go(location.hash.slice(1) || "linha", false);
  loadSamples();
  renderRemember();
  FS.autoOpen().then(renderRemember);
}
