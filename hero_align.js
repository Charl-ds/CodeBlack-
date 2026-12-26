/* v16: hand-picked hip position (image px) for every pose of the 12 classic heroes, so poses never jump sideways */
'use strict';
(function(){
  const P = ['base','run','atk1','atk2','jump','guard','skill','hit'], CELL = [8,420,833,1245,8,420,833,1245];
  const D = {
    kuro:[75,600,960,1370,170,520,925,1380], akane:[110,570,950,1380,135,545,930,1380],
    goro:[115,560,950,1355,115,525,935,1375], ren:[120,555,955,1375,125,555,955,1380],
    kage:[105,575,955,1380,125,520,925,1375], sora:[60,545,955,1370,115,550,955,1355],
    jin:[95,545,940,1375,125,510,950,1370], vex:[125,575,970,1385,130,545,970,1385],
    raijin:[95,565,990,1375,145,530,915,1400], carmilla:[105,535,945,1380,125,510,955,1375],
    kurogane:[100,580,935,1350,110,520,925,1375], umbra:[130,600,970,1375,140,550,930,1385]
  };
  const A = window.SE_HERO_ANCHOR = {};
  Object.keys(D).forEach(h => { A[h] = {}; D[h].forEach((x, i) => { A[h][P[i]] = (x - CELL[i]) / 1.72; }); });
})();
