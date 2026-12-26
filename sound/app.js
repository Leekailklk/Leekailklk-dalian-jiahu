/* 大连麻将夹胡练习 - 界面与流程 */
(function () {
  'use strict';
  var L = window.MJLogic;
  // 有声版：本地音频队列（sound.js 在本文件之前加载）
  var SND = window.MJSound || {
    playTile: function () {}, playEvent: function () {}, whenIdle: function (cb) { cb(); },
    isBusy: function () { return false; }, flush: function () {},
    setEnabled: function () {}, isEnabled: function () { return false; }
  };
  var NAMES = ['你', '下家', '对家', '上家'];
  var DEAD_WALL = 14; // 牌墙留 7 墩
  var S = null, timer = null, cheatMode = false;
  var START_SCORE = 200; // 四家开局各 200 分，累计计分；任一家负分即整场结束
  function freshMatch() { return { scores: [START_SCORE, START_SCORE, START_SCORE, START_SCORE], dealer: 0, over: false }; }
  var MATCH = freshMatch();
  var landscapeMode = null; // null=跟随物理方向, true=强制横屏布局, false=强制竖屏布局
  var generation = 0; // 局次：避免上一局排队的声音回调推进新局
  var undoStack = []; // v2.8.0 回退栈：每次玩家操作前保存整局快照，最多 10 步
  var MAX_UNDO = 10;
  var suppressUndo = false; // 吃/碰/杠后紧接着的同回合出牌，与前面的操作合并为一步回退

  /* 音效：打牌报牌名、吃、碰、听、胡 */
  function sfxTile(t) { SND.playTile(t); }
  function sfx(name) { SND.playEvent(name); }
  /* 节奏控制：先等当前所有音效播完，再延时推进；generation 防止跨局误触发 */
  function later(fn, delay) {
    var gen = generation;
    function arm() {
      if (gen !== generation) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () { timer = null; if (gen === generation) fn(); }, delay);
    }
    if (SND.isBusy()) SND.whenIdle(arm); else arm();
  }

  /* ---------- 真实麻将牌面 SVG（离线内置，不依赖字体或网络） ---------- */
  var CN_NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  var FACE_CACHE = {};
  // n 饼/n 条 的圆点布局：viewBox 0 0 40 54
  function dotLayout(n) {
    var LAYOUTS = {
      1: [[20, 27]],
      2: [[20, 15], [20, 39]],
      3: [[11, 13], [20, 27], [29, 41]],
      4: [[12, 15], [28, 15], [12, 39], [28, 39]],
      5: [[12, 14], [28, 14], [20, 27], [12, 40], [28, 40]],
      6: [[12, 13], [12, 27], [12, 41], [28, 13], [28, 27], [28, 41]],
      7: [[11, 11], [20, 18], [29, 25], [12, 37], [28, 37], [12, 48], [28, 48]],
      8: [[12, 10], [12, 22], [12, 34], [12, 46], [28, 10], [28, 22], [28, 34], [28, 46]],
      9: [[11, 13], [20, 13], [29, 13], [11, 27], [20, 27], [29, 27], [11, 41], [20, 41], [29, 41]]
    };
    return LAYOUTS[n] || [[20, 27]];
  }
  function bambooSVG(x, y) {
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      '<rect x="-2.6" y="-5" width="5.2" height="10" rx="2.4" fill="#177245" stroke="#0c4a27" stroke-width="0.7"/>' +
      '<line x1="-2.6" y1="-1.7" x2="2.6" y2="-1.7" stroke="#0c4a27" stroke-width="0.8"/>' +
      '<line x1="-2.6" y1="1.7" x2="2.6" y2="1.7" stroke="#0c4a27" stroke-width="0.8"/>' +
      '<circle cx="0" cy="0" r="0.8" fill="#c0392b"/></g>';
  }
  // 真实麻将一条：开屏孔雀（FluffyStuff riichi-mahjong-tiles, CC0），离线内联
  var BIRD_SVG = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="1.7 5.3 295.3 396.3"><defs id="defs4"><linearGradient id="linearGradient10055" osb:paint="solid"><stop style="stop-color:#000000;stop-opacity:1;" offset="0" id="stop10057"></stop></linearGradient><marker inkscape:stockid="Arrow1Lstart" orient="auto" refY="0" refX="0" id="Arrow1Lstart" style="overflow:visible" inkscape:isstock="true"><path id="path4978" d="M 0,0 5,-5 -12.5,0 5,5 0,0 Z" style="fill:#000000;fill-opacity:1;fill-rule:evenodd;stroke:#ff5c00;stroke-width:1pt;stroke-opacity:1" transform="matrix(0.8,0,0,0.8,10,0)" inkscape:connector-curvature="0"></path></marker><clipPath clipPathUnits="userSpaceOnUse" id="clipPath4243"><circle style="opacity:1;fill:#000000;fill-opacity:0.29670332;fill-rule:nonzero;stroke:#000000;stroke-width:19.13299942;stroke-linecap:butt;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="circle4245" cx="-264.65997" cy="-198.20665" r="293.95438"></circle></clipPath><clipPath clipPathUnits="userSpaceOnUse" id="clipPath7847"><ellipse style="opacity:1;fill:#822600;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:12;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="ellipse7849" cx="394" cy="552.36218" rx="349.49533" ry="216"></ellipse></clipPath><clipPath clipPathUnits="userSpaceOnUse" id="clipPath4243-1"><circle style="opacity:1;fill:#000000;fill-opacity:0.29670332;fill-rule:nonzero;stroke:#000000;stroke-width:19.13299942;stroke-linecap:butt;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="circle4245-4" cx="-264.65997" cy="-198.20665" r="293.95438"></circle></clipPath><clipPath clipPathUnits="userSpaceOnUse" id="clipPath7876"><circle style="opacity:1;fill:#000000;fill-opacity:0.29670332;fill-rule:nonzero;stroke:#000000;stroke-width:19.13299942;stroke-linecap:butt;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="circle7878" cx="-264.65997" cy="-198.20665" r="293.95438"></circle></clipPath><clipPath clipPathUnits="userSpaceOnUse" id="clipPath14693"><rect style="opacity:1;fill:#a53c3c;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:8;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="rect14695" width="131.78395" height="168.82127" x="-332.59583" y="383.49765" rx="1.2551664" ry="3.7514515" transform="matrix(0.99939083,-0.03489951,0.03489951,0.99939083,0,0)"></rect></clipPath><clipPath clipPathUnits="userSpaceOnUse" id="clipPath14952"><ellipse style="opacity:1;fill:#a53c3c;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:7;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="ellipse14954" cx="-271.34384" cy="647.25604" rx="69.057365" ry="116.91089" transform="matrix(0.99939083,-0.03489951,0.03489951,0.99939083,0,0)"></ellipse></clipPath><pattern y="0" x="0" height="6" width="6" patternUnits="userSpaceOnUse" id="EMFhbasepattern"></pattern></defs><g transform="translate(0,-652.36216)"><g id="g8091" transform="matrix(0.46690407,0,0,0.49873619,-17.749353,624.086)"><use height="100%" width="100%" transform="matrix(0.97502005,-0.2158284,0.22383997,0.97607119,-18.206062,79.986289)" id="use8027" xlink:href="#path8025" y="0" x="0"></use><path sodipodi:nodetypes="cccccccccccccccccc" inkscape:connector-curvature="0" id="path8025" d="m 293.03997,673.85105 -6.48067,58.53848 c -18.40275,-0.94174 -31.30738,-7.63032 -43.6405,-11.53986 7.70013,14.94339 21.57114,24.31967 38.77427,33.5508 l -6.42343,41.35998 c -27.11146,-4.67369 -31.47135,-5.42045 -52.55588,-8.46154 18.84377,7.42934 25.5128,11.40601 38.50484,17.71047 -22.79997,3.80324 -29.59732,5.08388 -60.79326,12.18214 32.16241,-1.20595 43.32022,0.48929 68.43617,-0.40456 -10.85088,7.99164 -21.69369,10.38461 -31.45648,24.61746 25.97701,-5.2727 46.71847,-16.75397 60.16197,-23.19881 12.40823,-1.6986 21.10735,-4.15105 38.94182,-7.14634 -7.73033,-4.87842 -21.38125,-8.30987 -35.60437,-11.69578 l 5.44363,-43.43589 c 25.69643,-4.21215 43.57109,-16.88914 56.43054,-21.37992 -19.78916,3.63066 -31.81973,1.84949 -52.44499,-0.30165 l 6.77583,-59.51934 z" style="fill:#b93c3c;fill-opacity:1;fill-rule:evenodd;stroke:none;stroke-width:1px;stroke-linecap:butt;stroke-linejoin:miter;stroke-opacity:1"></path><path sodipodi:nodetypes="ccccccc" inkscape:connector-curvature="0" id="path8021" d="m 205.67635,526.53066 c -27.32559,-13.07098 -34.65409,-22.28002 -43.3039,-31.74426 -17.85986,-19.09724 -35.06523,-29.80297 -55.83498,-43.12141 17.83824,15.23345 33.4055,27.66434 48.75249,54.20487 l -49.47455,-9.25046 c 36.11753,12.49428 63.51182,28.86559 81.97459,46.79468 z" style="fill:#000000;fill-opacity:1;fill-rule:evenodd;stroke:none;stroke-width:1px;stroke-linecap:butt;stroke-linejoin:miter;stroke-opacity:1"></path><path sodipodi:nodetypes="cccccc" inkscape:connector-curvature="0" id="path8017" d="m 539.91824,586.55294 c 41.59994,-19.48882 77.21303,-43.33083 130.06757,-56.41007 -59.04898,22.3095 -91.22822,43.25599 -120.17137,73.5587 -3.11918,6.38776 0.4958,12.77551 1.65331,19.16327 L 522.44677,572.8905 c 6.8565,7.18264 12.1566,15.92846 17.47147,13.66244 z" style="fill:#000000;fill-opacity:1;fill-rule:evenodd;stroke:#000000;stroke-width:0.91780353px;stroke-linecap:butt;stroke-linejoin:miter;stroke-opacity:1"></path><path sodipodi:nodetypes="cccccc" inkscape:connector-curvature="0" id="path8015" d="m 497.25019,523.92856 c 12.09173,17.88662 78.17632,-38.97952 112.69213,-61.32115 l -64.01112,52.28784 62.35408,-36.45957 c -36.53865,28.58695 -79.53222,47.52688 -93.7614,77.89866 z" style="fill:#000000;fill-opacity:1;fill-rule:evenodd;stroke:#000000;stroke-width:0.64343536px;stroke-linecap:butt;stroke-linejoin:miter;stroke-opacity:1"></path><path inkscape:original-d="m 229.02334,175.18539 c -6.92751,4.7356 -33.00026,0.4097 -43.62347,15.94675 -30.92642,45.23167 -55.47436,45.51635 5.96874,120.81035 -45.05712,28.69001 -104.489397,105.16731 28.70057,131.88373 116,19.92616 164.24705,5.40252 280.24705,4.00995 158.2902,-13.87304 93.27461,-116.70383 44.90551,-137.14283 C 601.29949,228.82217 540.38715,203.35067 509.31623,190.1438 563.73779,62.384306 429.15905,81.285988 380.40938,123.88078 330.82664,58.184147 296.21652,90.672835 271.25739,133.36829 c -22.17595,37.93451 -25.89501,31.28004 -42.23405,41.8171 z" inkscape:path-effect="#path-effect7963" sodipodi:nodetypes="csccccccsc" inkscape:connector-curvature="0" id="path7953" d="m 240.70089,192.26798 c -5.67953,0.86388 -9.1821,-0.21119 -11.53926,-2.04008 -3.21729,-2.17768 -5.54659,-4.74665 -7.63196,-7.38673 0,0 0,0 0,0 -5.23676,-6.59676 -9.59523,-13.51595 -15.62588,-19.88851 0,0 -10e-6,0 -10e-6,0 -1.17382,-1.27761 -2.40358,-2.53057 -3.70354,-3.74593 -3.26736,7.73183 -5.98695,15.86889 -6.39959,23.71338 -0.4028,7.70441 1.71927,15.09639 6.66954,19.79717 0.14605,-0.17923 0.90733,-0.56984 1.87003,-1.15247 1.54594,-0.84873 4.20347,-1.36146 7.66047,-2.04585 l 0,0 c 3.03493,-0.52764 6.94326,-0.87578 11.65425,-1.53734 l 0,0 c 1.86485,-0.23202 4.26903,-0.64586 7.17638,-1.36945 2.08153,-0.29227 5.4314,-1.66439 9.86957,-4.34419 z m -38.2307,10.4493 c -1.21489,-1.00129 -2.51887,-1.87335 -3.90405,-2.58291 -14.35666,-0.67905 -27.98978,-3.0628 -41.82624,-5.22165 4.0287,8.91126 7.91974,17.99294 12.15303,26.78571 2.52184,5.18672 5.24731,10.20399 8.52399,14.56216 1.04039,-1.59867 2.3262,-3.3565 3.76373,-5.31803 6.41913,-8.5238 14.00722,-17.54242 21.30069,-28.13123 l 1e-5,-1e-5 c -0.0458,-0.0181 -0.0474,-0.0496 -0.0112,-0.094 z m -25.05327,33.54331 c -3.09397,-0.59531 -6.20278,-1.07611 -9.35901,-1.3188 -7.32703,-0.64983 -15.21671,0.0851 -22.77706,4.02342 0,0 0,0 0,0 -4.42614,2.34291 -8.63311,5.65041 -12.42441,9.61043 3.69473,2.71482 7.60025,4.74926 11.5501,6.2297 11.55534,4.20417 23.052,4.10839 34.1382,3.34919 -1.94861,-3.96684 -3.50525,-7.34292 -4.04068,-10.17689 l 0,0 c -0.36296,-1.94676 -0.56332,-3.56347 -0.30521,-4.57564 l 0,0 c 0.0489,-0.99763 0.70519,-2.49111 1.60795,-4.38054 0.43096,-0.86769 0.97478,-1.7846 1.61012,-2.76087 z m 1.12782,21.89394 c 0,0 -0.002,0.002 -0.002,0.002 -9.64006,14.4054 -16.65276,26.37907 -21.99779,34.70832 15.4277,0.85486 29.68316,4.32341 43.17578,11.684 -8.4599,-15.65541 -16.1274,-30.80013 -21.17581,-46.39345 0,0 -5e-4,-0.001 -5e-4,-0.001 z m 21.17631,46.39446 c -1.96898,3.24558 -3.74997,5.89276 -5.40046,7.8689 -9.44143,1.93767 -19.12142,2.49135 -28.9585,1.75673 3.4761,6.55498 8.10672,17.36439 13.72795,31.9734 7.7428,-11.58021 16.46909,-22.31582 25.85157,-32.01967 -1.76256,-3.21936 -3.5078,-6.40983 -5.22056,-9.57936 z m -20.63101,41.59903 c -5.42554,-0.0316 -10.88393,-0.4875 -16.35914,-1.34888 -9.89803,-2.08642 -20.25708,-3.27247 -31.05309,-2.87188 2.28712,4.91333 4.82882,9.62023 7.65059,14.04496 5.69589,8.95469 12.63858,16.84534 20.73024,22.16697 0.80986,-2.91256 2.15603,-6.02336 3.78534,-9.27083 2.56376,-4.95611 6.05588,-9.80621 10.07181,-14.61175 l 0,0 c 1.67025,-2.74589 3.39632,-5.44951 5.17425,-8.10859 z m -19.0314,31.99117 c -3.7649,0.27514 -7.5358,0.89393 -11.27173,1.94701 -10.7497,2.92746 -21.37433,9.89515 -28.7614,21.38533 1.68019,0.73292 3.3705,1.38022 5.06458,1.93831 14.96227,4.72295 29.15127,1.95612 40.74901,-3.88639 -2.81074,-2.90469 -4.99851,-5.80183 -5.758,-8.51381 l 0,0 c -1.02028,-2.54233 -1.17176,-5.92787 -0.73381,-9.36586 0.13364,-1.13146 0.37671,-2.3011 0.71135,-3.50459 z m 5.78046,21.38426 c -0.72956,1.49899 -1.39263,3.05091 -1.98889,4.64467 -4.50508,12.57457 -4.97283,27.1274 -3.31151,41.83517 6.16198,-3.60588 11.85609,-7.68066 17.20205,-11.97563 6.86257,-5.50613 13.15487,-11.41 19.00345,-17.60258 -3.38686,-1.14946 -6.68548,-2.40597 -9.88111,-3.79431 l 0,0 c -7.93163,-3.5462 -14.95972,-7.22637 -19.84908,-11.92655 l 0,-1e-5 c -0.40174,-0.39343 -0.79405,-0.78716 -1.17491,-1.18076 z m 30.9051,16.90163 c 2.08149,15.25596 6.28971,30.73897 11.60686,46.07568 3.6539,-4.0912 7.16432,-8.25272 10.5611,-12.45886 6.35519,-8.0431 12.55784,-16.15273 18.58573,-24.32995 -4.54833,-0.70407 -9.09592,-1.44761 -13.6423,-2.22683 -9.44124,-1.93676 -18.5577,-4.15701 -27.11139,-7.06004 z m 40.75369,9.28687 c 5.20455,14.7617 10.85265,29.4876 17.03198,44.14947 9.23193,-12.74911 18.02212,-25.66775 26.29072,-38.75973 -14.43801,-1.31746 -28.88404,-3.15467 -43.3227,-5.38974 z m 43.3227,5.38974 c 4.66871,10.90437 9.65533,21.76117 14.99786,32.55816 1.71549,3.46933 3.46491,6.93077 5.24666,10.38424 8.23229,-13.38115 15.93663,-26.9274 23.20105,-40.60018 -8.86099,-0.15069 -17.69351,-0.48691 -26.48966,-1.04099 -5.65012,-0.34917 -11.3024,-0.78535 -16.95591,-1.30123 z m 43.44557,2.34222 c 7.29931,13.92046 15.11014,27.71728 23.32191,41.38458 4.29824,-8.26568 8.4521,-16.5669 12.48004,-24.89558 2.75362,-5.69011 5.45682,-11.39152 8.12346,-17.10238 -2.89209,0.11644 -5.77899,0.22167 -8.6608,0.31326 -11.79249,0.37436 -23.55343,0.49928 -35.26461,0.30012 z m 43.92541,-0.61338 c 8.1957,13.47552 16.69926,26.86126 25.27588,40.21155 6.55257,-14.17088 12.9634,-28.36366 19.43981,-42.55077 -15.04931,0.85791 -29.9501,1.74473 -44.71569,2.33922 z m 44.71569,-2.33922 c 3.61002,5.61287 7.22119,11.22732 10.81598,16.8474 4.93535,7.72643 9.88704,15.46347 14.84308,23.2131 6.48238,-14.13475 12.93769,-28.23513 19.41936,-42.29061 -11.76766,0.45857 -23.50787,1.03083 -35.21981,1.67675 -3.29335,0.18087 -6.5795,0.36643 -9.85861,0.55336 z m 45.07842,-2.23011 c 8.56438,13.46915 17.12372,26.98634 25.61614,40.56188 5.31204,-11.42464 10.65532,-22.81213 16.05917,-34.15671 1.12832,-2.60765 2.22163,-5.2201 3.27573,-7.83618 -1.21211,0.12328 -2.42822,0.24096 -3.648,0.35372 -13.80416,0.16192 -27.57228,0.54221 -41.30304,1.07729 z m 44.95104,-1.43101 c 8.04688,13.0309 17.10437,25.80054 27.85606,37.80682 5.63328,-15.03909 9.76312,-30.19178 11.68093,-45.25888 -12.32908,3.89773 -25.67133,6.04174 -39.53699,7.45206 z m 39.53699,-7.45206 c 0.53934,0.57862 1.08365,1.15456 1.63301,1.72774 10.14073,10.42376 21.68378,20.30969 35.84494,27.46056 0.763,-9.68213 0.45532,-19.16016 -1.32313,-28.09304 -1.24927,-6.19125 -3.27298,-12.07988 -6.06926,-17.31881 -1.30031,1.33067 -2.75365,2.63522 -4.30103,3.90295 -6.39021,5.1765 -15.12591,8.78818 -24.79527,12.00336 l 0,0 c -0.32902,0.10702 -0.65878,0.21276 -0.98926,0.31724 z m 30.08556,-16.22355 c 9.57254,4.32597 20.6293,6.3581 32.41399,4.11658 4.68137,-0.91847 9.40121,-2.49677 14.03417,-4.67727 -7.75132,-10.00598 -17.77866,-16.65283 -28.11236,-20.08159 -3.87397,-1.31272 -7.79998,-2.21632 -11.7375,-2.77458 0.2466,1.26483 0.41343,2.50559 0.48842,3.71727 l -10e-6,0 c 0.30054,4.36888 -0.21501,8.69651 -1.78427,12.03288 -0.97575,2.60039 -2.87171,5.17921 -5.30244,7.66671 z m 6.5983,-23.41686 c 9.33933,-5.62247 17.45333,-14.39327 23.98013,-24.58583 2.26051,-3.51709 4.34809,-7.21739 6.26387,-11.07005 -13.92112,-0.96217 -27.27535,0.64671 -39.75343,3.90021 -2.19696,0.57391 -4.36694,1.20215 -6.5072,1.88386 0.58201,0.67026 1.15506,1.34926 1.71893,2.03654 l 0,0 c 4.21216,5.19314 7.80523,10.63014 10.39245,16.2531 l 0,0 c 1.78235,3.98326 3.18452,7.88555 3.90525,11.58217 z m -16.01663,-29.87181 c 5.59472,-12.40101 9.33262,-26.16269 10.64933,-40.84803 0.29459,-1.2574 0.58903,-2.40865 0.87882,-3.45328 -12.41233,8.63045 -26.18942,11.07982 -39.04255,7.94217 -0.62978,-0.68398 -1.30235,-1.45098 -2.01851,-2.29898 -0.31194,1.05626 -0.62851,2.11264 -0.94935,3.1692 6.01185,6.95713 12.07034,15.07616 18.22238,23.77425 l 0,0 c 4.41577,3.46643 8.52243,7.41047 12.25988,11.71467 z m -29.53291,-38.65812 c 11.53568,-11.3518 25.6839,-16.46016 42.48931,-16.83506 -2.10621,-2.37657 -4.51412,-5.22104 -7.23652,-8.50229 -6.78677,-8.84052 -14.4343,-16.81058 -22.93197,-22.82929 -0.93527,3.6766 -2.30187,7.49049 -3.91618,11.40761 -1.80382,12.32066 -4.79385,24.53242 -8.40464,36.75903 z m 12.32082,-48.16664 c 5.71419,-0.87619 11.41433,-2.28824 17.02662,-4.42685 8.92539,-3.38422 17.65479,-8.70438 25.12765,-16.5137 -3.39234,-1.86879 -6.85121,-3.44952 -10.34228,-4.70387 -12.04026,-4.31297 -24.31471,-4.43087 -35.02993,-1.28151 1.80818,2.75063 3.16798,5.77003 3.86802,8.78074 l 0,1e-5 c 0.90651,3.44735 0.96759,7.52689 0.51409,11.81818 -0.2146,2.05708 -0.61504,4.16838 -1.16417,6.327 z m -3.21794,-26.92593 c 0,0 0.0259,-0.0329 0.0259,-0.0329 9.07068,-11.64655 12.76995,-27.81336 13.1994,-44.67655 -6.55709,2.49154 -12.68908,5.58953 -18.43781,9.00358 -7.63199,4.87534 -15.48198,8.18195 -23.94056,9.58291 4.11007,3.52328 8.02973,7.09368 11.7133,10.7877 l 10e-6,0 c 7.55337,4.81806 14.06157,9.69766 17.4326,15.32428 l 0,0 c 0,0 0.007,0.0109 0.007,0.0109 z M 513.5578,209.99229 c -0.0747,-11.09487 0.22363,-18.69804 2.05124,-22.38452 3.39952,-2.653 6.96103,-5.04526 10.67788,-7.20887 -5.85865,-2.43453 -14.39386,-8.62059 -25.83437,-17.09914 -0.81236,10.58966 -2.56122,21.36334 -4.70227,32.31118 6.21392,4.83606 12.18865,9.56468 17.80752,14.38135 z m -13.10525,-46.69253 c 8.25063,-5.54437 17.28028,-9.95573 26.99549,-13.68589 5.21001,-2.2955 10.392,-5.04642 15.3567,-8.42855 -13.21618,-9.35534 -27.91967,-15.59708 -42.035,-14.56603 -0.44094,0.0348 -0.88024,0.0766 -1.31768,0.12528 0.0413,0.10462 0.082,0.20981 0.12209,0.31553 2.10487,4.72283 1.95657,11.576 1.29048,19.27693 l 0,0 c 0.19158,5.59974 0.0258,11.2545 -0.41208,16.96273 z m -1.00049,-36.55519 c 5.449,-4.11121 10.1149,-9.70853 13.13689,-16.57579 3.05263,-6.93464 4.39724,-15.143077 3.78911,-23.751483 0,0 0,-2e-6 0,-2e-6 -0.0544,-0.741198 -0.12167,-1.485073 -0.20155,-2.231252 -16.82382,5.35875 -28.07484,16.976467 -35.69199,29.437487 5.23639,1.14671 9.8056,2.61666 12.72236,4.97061 1.45921,1.06436 2.74974,2.2812 3.72123,3.57622 l 0,0 c 0.99405,1.25794 1.83865,2.83726 2.52395,4.57421 z m -18.96754,-13.12104 c -0.10139,-0.53978 -0.20982,-1.07988 -0.3251,-1.62007 -3.13255,-14.125545 -10.70843,-27.911668 -20.40381,-40.579538 -1.46063,2.759733 -2.81252,5.543906 -4.06877,8.341868 -5.29271,11.743143 -8.97188,23.73853 -11.36579,35.74317 4.91822,-1.14798 9.83881,-1.99558 14.7302,-2.47967 7.44457,-0.68286 14.51404,-0.74736 20.83997,0.46626 l 0,0 c 0.19868,0.0422 0.39646,0.0849 0.5933,0.12798 z m -36.16347,1.88543 c -4.65369,-5.74446 -9.79634,-11.25473 -15.33176,-16.503385 -5.94597,-5.637726 -12.35047,-10.982898 -19.21202,-15.957555 -1.98288,12.163383 -2.81991,24.23363 -2.43746,36.00319 -0.40303,3.5175 -1.14206,6.95994 -2.20115,10.30927 2.20613,-0.61163 4.43686,-1.21009 6.68865,-1.79756 l 0,0 c 7.29317,-3.85231 15.04494,-7.00738 23.06323,-9.49767 l 0,0 c 3.13702,-0.96408 6.28328,-1.82169 9.43051,-2.55629 z m -39.18239,13.85152 c -13.72932,-8.13718 -21.38037,-14.30187 -23.54326,-16.94474 -0.1682,-1.44215 -0.30403,-2.88989 -0.40982,-4.34371 -3.74506,3.31957 -12.31654,7.22057 -23.41339,13.18137 7.05346,4.85689 14.03496,10.59944 21.18646,16.65126 8.12024,-3.18611 16.93399,-5.9808 26.18001,-8.54418 z m -47.36647,-8.10708 c -2.21737,-15.12872 -1.85955,-30.833208 -2.00793,-47.77528 -0.17548,0.109876 -0.3513,0.220335 -0.52748,0.33138 0,0 0,2e-6 0,2e-6 -11.20413,5.592131 -20.82689,13.65288 -25.76066,23.437284 0,0 0,2e-6 0,2e-6 -1.61005,3.213282 -2.72662,6.578562 -3.3492,9.982802 0.75053,-0.0298 1.49313,-0.002 2.20857,0.0859 l 0,0 c 2.28466,0.1505 5.0415,1.21255 8.05104,2.67962 l 0,0 c 7.35535,2.51309 14.40574,6.45203 21.38566,11.25827 z m -31.64527,-14.02381 c -1.44901,-5.19269 -4.21889,-10.178716 -8.1399,-14.500163 -6.44481,-7.083176 -15.66603,-12.123018 -26.00499,-15.521711 -0.3317,12.155989 2.62908,23.481334 6.56375,33.692644 1.53563,3.97296 3.254,7.82236 5.12084,11.56896 1.07365,-1.27528 2.16941,-2.50179 3.29183,-3.67431 5.74546,-5.53466 10.84281,-10.13861 15.44079,-10.95439 l 0,0 c 1.20523,-0.35266 2.47745,-0.5614 3.72768,-0.61103 z m -22.4603,15.23973 c -14.67788,-3.95981 -30.77218,-5.1066 -46.96509,-5.11605 2.11001,3.85976 4.30869,7.63379 6.56266,11.34231 5.99117,9.51418 11.92568,19.11365 16.98853,29.52534 3.259,-4.89986 6.16589,-9.74205 8.86869,-14.40959 4.67498,-7.86213 9.35142,-15.1728 14.54521,-21.34201 z m -23.4139,35.7516 c -6.54029,-0.14274 -13.03394,-0.51302 -19.38186,-1.29986 -9.49027,-1.15834 -18.88403,-3.27585 -25.4828,-8.81094 -1e-5,-1e-5 0.0273,0.0575 0.0272,0.0575 0,0 1e-5,0 1e-5,0 3.1593,5.65258 3.41024,12.68945 3.20951,19.78007 0,0 0,0 0,0 -0.30109,8.46437 -0.3383,16.9242 1.61329,24.6276 2.10648,-1.41085 4.89438,-2.79189 8.18427,-4.41415 3.37054,-1.54667 7.50503,-3.81284 12.10378,-7.1768 l 0,0 c 5.8573,-4.66015 10.24532,-9.5205 13.52095,-14.00284 l 0,0 c 2.21319,-2.92421 4.27142,-5.85256 6.20561,-8.76059 z" style="fill:#004900;fill-opacity:1;fill-rule:evenodd;stroke:none;stroke-width:1px;stroke-linecap:butt;stroke-linejoin:miter;stroke-opacity:1"></path><path sodipodi:nodetypes="cccssc" inkscape:connector-curvature="0" id="path7923" d="M 86.22994,705.12826 C 113.37049,405.42899 543.65523,454.44072 544.39797,451.78891 l -49.41028,62.90362 c 0,0 70.69854,175.95815 147.19666,186.58365 44.36127,6.16173 -117.16805,-14.07003 -276.18142,-14.46648 -131.19571,-0.3271 -264.51051,18.82826 -279.77299,18.31856 z" style="fill:#000000;fill-opacity:1;fill-rule:evenodd;stroke:#000000;stroke-width:1.99338639;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-opacity:1"></path><path sodipodi:open="true" d="m 202.85915,575.39804 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.405,-5.92936 25.182831,16.605751 0 0 1 8.88908,-22.70454 25.182831,16.605751 0 0 1 34.45813,5.79363" sodipodi:end="5.7459523" sodipodi:start="5.7579084" sodipodi:ry="16.605751" sodipodi:rx="25.182831" sodipodi:cy="583.72504" sodipodi:cx="181.07133" sodipodi:type="arc" id="path7927" style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path7931" sodipodi:type="arc" sodipodi:cx="225.15851" sodipodi:cy="545.87122" sodipodi:rx="25.182831" sodipodi:ry="16.605751" sodipodi:start="5.7579084" sodipodi:end="5.7459523" d="m 246.94632,537.54422 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.40499,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70454 25.182831,16.605751 0 0 1 34.45813,5.79363" sodipodi:open="true"></path><path sodipodi:open="true" d="m 275.34915,578.31033 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.40499,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70453 25.182831,16.605751 0 0 1 34.45814,5.79363" sodipodi:end="5.7459523" sodipodi:start="5.7579084" sodipodi:ry="16.605751" sodipodi:rx="25.182831" sodipodi:cy="586.63733" sodipodi:cx="253.56134" sodipodi:type="arc" id="path7933" style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path7935" sodipodi:type="arc" sodipodi:cx="216.63756" sodipodi:cy="624.18146" sodipodi:rx="25.182831" sodipodi:ry="16.605751" sodipodi:start="5.7579084" sodipodi:end="5.7459523" d="m 238.42537,615.85446 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.40499,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70454 25.182831,16.605751 0 0 1 34.45813,5.79364" sodipodi:open="true"></path><path style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path7937" sodipodi:type="arc" sodipodi:cx="146.91129" sodipodi:cy="623.58832" sodipodi:rx="25.182831" sodipodi:ry="16.605751" sodipodi:start="5.7579084" sodipodi:end="5.7459523" d="m 168.6991,615.26132 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.405,-5.92936 25.182831,16.605751 0 0 1 8.88908,-22.70454 25.182831,16.605751 0 0 1 34.45813,5.79364" sodipodi:open="true"></path><path sodipodi:open="true" d="m 211.535,659.07291 a 25.182831,16.605751 0 0 1 -9.09474,22.66909 25.182831,16.605751 0 0 1 -34.405,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70454 25.182831,16.605751 0 0 1 34.45814,5.79363" sodipodi:end="5.7459523" sodipodi:start="5.7579084" sodipodi:ry="16.605751" sodipodi:rx="25.182831" sodipodi:cy="667.3999" sodipodi:cx="189.74719" sodipodi:type="arc" id="path7939" style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path7941" sodipodi:type="arc" sodipodi:cx="129.74399" sodipodi:cy="665.66467" sodipodi:rx="25.182831" sodipodi:ry="16.605751" sodipodi:start="5.7579084" sodipodi:end="5.7459523" d="m 151.5318,657.33768 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.40499,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70454 25.182831,16.605751 0 0 1 34.45813,5.79363" sodipodi:open="true"></path><path style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path7989" sodipodi:type="arc" sodipodi:cx="429.85782" sodipodi:cy="597.99426" sodipodi:rx="25.182831" sodipodi:ry="16.605751" sodipodi:start="5.7579084" sodipodi:end="5.7459523" d="m 451.64563,589.66727 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.40499,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70454 25.182831,16.605751 0 0 1 34.45813,5.79363" sodipodi:open="true"></path><path sodipodi:open="true" d="m 476.05704,624.89731 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.40499,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70454 25.182831,16.605751 0 0 1 34.45813,5.79363" sodipodi:end="5.7459523" sodipodi:start="5.7579084" sodipodi:ry="16.605751" sodipodi:rx="25.182831" sodipodi:cy="633.2243" sodipodi:cx="454.26923" sodipodi:type="arc" id="path7991" style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path sodipodi:open="true" d="m 506.57809,664.41617 a 25.182831,16.605751 0 0 1 -9.09474,22.66909 25.182831,16.605751 0 0 1 -34.405,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70454 25.182831,16.605751 0 0 1 34.45814,5.79363" sodipodi:end="5.7459523" sodipodi:start="5.7579084" sodipodi:ry="16.605751" sodipodi:rx="25.182831" sodipodi:cy="672.74316" sodipodi:cx="484.79028" sodipodi:type="arc" id="path7993" style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path sodipodi:open="true" d="m 515.92306,588.08548 a 25.182831,16.605751 0 0 1 -9.09474,22.66909 25.182831,16.605751 0 0 1 -34.405,-5.92936 25.182831,16.605751 0 0 1 8.88908,-22.70454 25.182831,16.605751 0 0 1 34.45813,5.79363" sodipodi:end="5.7459523" sodipodi:start="5.7579084" sodipodi:ry="16.605751" sodipodi:rx="25.182831" sodipodi:cy="596.41248" sodipodi:cx="494.13525" sodipodi:type="arc" id="path7995" style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path7997" sodipodi:type="arc" sodipodi:cx="519.4668" sodipodi:cy="635.16718" sodipodi:rx="25.182831" sodipodi:ry="16.605751" sodipodi:start="5.7579084" sodipodi:end="5.7459523" d="m 541.25461,626.84018 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.40499,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70454 25.182831,16.605751 0 0 1 34.45813,5.79363" sodipodi:open="true"></path><path sodipodi:open="true" d="m 569.76157,662.06406 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.405,-5.92936 25.182831,16.605751 0 0 1 8.88908,-22.70454 25.182831,16.605751 0 0 1 34.45813,5.79363" sodipodi:end="5.7459523" sodipodi:start="5.7579084" sodipodi:ry="16.605751" sodipodi:rx="25.182831" sodipodi:cy="670.39105" sodipodi:cx="547.97375" sodipodi:type="arc" id="path7999" style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path8001" sodipodi:type="arc" sodipodi:cx="475.02408" sodipodi:cy="555.2851" sodipodi:rx="25.182831" sodipodi:ry="16.605751" sodipodi:start="5.7579084" sodipodi:end="5.7459523" d="m 496.81189,546.9581 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.40499,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70454 25.182831,16.605751 0 0 1 34.45813,5.79363" sodipodi:open="true"></path><path sodipodi:open="true" d="m 436.46362,545.14792 a 25.182831,16.605751 0 0 1 -9.09474,22.66909 25.182831,16.605751 0 0 1 -34.405,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70454 25.182831,16.605751 0 0 1 34.45814,5.79363" sodipodi:end="5.7459523" sodipodi:start="5.7579084" sodipodi:ry="16.605751" sodipodi:rx="25.182831" sodipodi:cy="553.47491" sodipodi:cx="414.67581" sodipodi:type="arc" id="path8003" style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path8005" sodipodi:type="arc" sodipodi:cx="451.50793" sodipodi:cy="513.3667" sodipodi:rx="25.182831" sodipodi:ry="16.605751" sodipodi:start="5.7579084" sodipodi:end="5.7459523" d="m 473.29575,505.0397 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.405,-5.92936 25.182831,16.605751 0 0 1 8.88908,-22.70453 25.182831,16.605751 0 0 1 34.45813,5.79363" sodipodi:open="true"></path><path sodipodi:open="true" d="m 440.3262,464.96359 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.40499,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70453 25.182831,16.605751 0 0 1 34.45814,5.79363" sodipodi:end="5.7459523" sodipodi:start="5.7579084" sodipodi:ry="16.605751" sodipodi:rx="25.182831" sodipodi:cy="473.29059" sodipodi:cx="418.53839" sodipodi:type="arc" id="path8007" style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path8009" sodipodi:type="arc" sodipodi:cx="482.06592" sodipodi:cy="475.40289" sodipodi:rx="25.182831" sodipodi:ry="16.605751" sodipodi:start="5.7579084" sodipodi:end="5.7459523" d="m 503.85373,467.0759 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.40499,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70454 25.182831,16.605751 0 0 1 34.45813,5.79363" sodipodi:open="true"></path><path inkscape:connector-curvature="0" id="path7987" d="m 272.88923,475.1926 c -23.28973,-1.45019 -52.549,-5.03538 -66.37946,-8.13356 -23.80127,-5.33177 -39.50915,-13.12812 -49.65138,-24.64366 -7.68025,-8.7202 -10.40351,-16.14546 -10.42732,-28.43114 -0.0405,-20.87821 11.86938,-46.58089 32.61194,-70.38003 2.29207,-2.62983 5.26904,-7.21219 6.6155,-10.18303 1.34644,-2.97083 4.56319,-9.41264 7.14833,-14.31514 l 4.70025,-8.91361 -12.4154,-14.1995 c -13.198,-15.09456 -18.15353,-21.62013 -24.33218,-32.04121 -2.11567,-3.56834 -5.07765,-8.3126 -6.58219,-10.54281 -3.33988,-4.95081 -2.4344,-9.48957 -2.41321,-14.06409 0.0431,-9.30687 7.59588,-20.25606 24.58738,-33.5875 7.62501,-5.98253 8.91602,-9.25479 31.46596,-10.29134 9.6285,-0.44259 18.80359,-1.22229 20.38909,-1.73267 7.20398,-2.31893 16.64297,-9.4717 22.40825,-16.98074 3.41125,-4.44303 5.41811,-8.03323 13.58968,-24.31149 12.25398,-24.41062 24.41902,-43.44901 34.59792,-54.146025 13.41667,-14.099574 22.92773,-17.625852 34.14141,-12.658117 12.4757,5.526827 23.26495,13.499307 36.97613,27.322772 l 6.94464,7.0015 6.3881,-2.44923 c 3.51345,-1.34708 10.60412,-3.69486 15.75704,-5.21729 5.15292,-1.52243 14.07145,-4.59491 19.81894,-6.82773 34.55595,-13.424615 70.30485,-12.414365 85.27073,2.40968 3.66145,3.62676 6.56018,9.77128 7.25041,15.36893 0.85677,6.94815 -0.86619,35.39656 -2.82422,46.63172 -3.09355,17.75081 -3.51933,15.41879 3.90134,21.36812 3.5319,2.83161 10.46933,9.03566 15.4165,13.78677 4.94717,4.75111 11.00188,10.25809 13.45491,12.23774 6.15742,4.96917 12.4123,12.72225 15.04282,18.64597 4.59435,10.34606 4.76897,19.58985 0.63286,33.50133 -1.36073,4.57671 -3.36722,12.51813 -4.45886,17.64763 -1.09165,5.12949 -3.33998,13.91136 -4.9963,19.51527 l -3.01147,10.18894 5.34643,6.43628 c 2.94055,3.53996 7.2735,9.04662 9.62876,12.23701 2.35528,3.19039 6.48982,7.6479 9.18787,9.90557 18.8579,15.77986 30.14007,37.73678 27.68333,53.87621 -1.19632,7.8591 -4.0021,13.58375 -10.36519,21.14817 -13.29012,15.79923 -37.7718,29.79522 -70.58767,40.35446 -7.28935,2.34551 -8.34795,2.46181 -28.82754,3.1668 -30.65178,1.05514 -38.50507,1.60724 -96.9326,6.81462 -17.44066,1.5544 -37.22355,3.20846 -43.96199,3.67569 -17.26825,1.19734 -59.08697,1.66196 -72.78954,0.80873 z" style="opacity:1;fill:#004900;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" sodipodi:nodetypes="ssssssscsssssssssssscssssssssssssscssssssssss"></path><path sodipodi:nodetypes="cssccccc" inkscape:connector-curvature="0" id="path8081" d="m 252.27553,375.37148 c -19.34213,2.58789 -54.33832,-16.75261 -57.16261,-15.57102 -1.34987,0.56474 43.65513,21.60765 39.92265,22.5103 -17.52397,4.23792 -36.72744,5.01925 -54.68202,7.06185 l 67,4 -68,16 c 23.16642,-0.68722 51.346,-7.4205 69.75,-2.75 -2.59545,-9.50202 0.19297,-22.67819 3.17198,-31.25113 z" style="fill:#ffffff;fill-opacity:1;fill-rule:evenodd;stroke:#ffffff;stroke-width:4.94639778;stroke-linecap:butt;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-opacity:1"></path><path inkscape:connector-curvature="0" id="path8019" d="m 309.65846,440.69367 -106.31016,-38.30905 48.75786,37.23594 -57.76803,-9.47515 84.38428,53.22269 z" style="fill:#b93c3c;fill-opacity:1;fill-rule:evenodd;stroke:none;stroke-width:1px;stroke-linecap:butt;stroke-linejoin:miter;stroke-opacity:1" sodipodi:nodetypes="cccccc"></path><g transform="matrix(0.88780381,0,0,0.88780381,29.358315,-235.49724)" id="g7969"><path style="opacity:1;fill:#004900;fill-opacity:1;fill-rule:nonzero;stroke:#ffffff;stroke-width:20.33586311;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path7899" sodipodi:type="arc" sodipodi:cx="-172.66649" sodipodi:cy="568.20685" sodipodi:rx="24.923891" sodipodi:ry="24.923891" sodipodi:start="6.2672801" sodipodi:end="4.733122" d="m -147.74575,567.81045 a 24.923891,24.923891 0 0 1 -15.22767,23.35821 24.923891,24.923891 0 0 1 -27.35941,-5.38055 24.923891,24.923891 0 0 1 -5.2484,-27.38508 24.923891,24.923891 0 0 1 23.43145,-15.11472" sodipodi:open="true" transform="matrix(0.61896829,-0.78541598,0.78541598,0.61896829,0,0)"></path><path transform="matrix(0.78873557,-0.61473263,0.61473263,0.78873557,0,0)" sodipodi:open="true" d="M 65.341771,652.4128 A 24.923891,24.923891 0 0 1 50.114104,675.77101 24.923891,24.923891 0 0 1 22.754689,670.39046 24.923891,24.923891 0 0 1 17.506286,643.00539 24.923891,24.923891 0 0 1 40.937742,627.89067" sodipodi:end="4.733122" sodipodi:start="6.2672801" sodipodi:ry="24.923891" sodipodi:rx="24.923891" sodipodi:cy="652.8092" sodipodi:cx="40.421032" sodipodi:type="arc" id="path7901" style="opacity:1;fill:#004900;fill-opacity:1;fill-rule:nonzero;stroke:#ffffff;stroke-width:20.33586311;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path style="opacity:1;fill:#004900;fill-opacity:1;fill-rule:nonzero;stroke:#ffffff;stroke-width:20.33586311;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path7903" sodipodi:type="arc" sodipodi:cx="-119.08728" sodipodi:cy="672.25208" sodipodi:rx="24.923891" sodipodi:ry="24.923891" sodipodi:start="6.2672801" sodipodi:end="4.733122" d="m -94.166542,671.85567 a 24.923891,24.923891 0 0 1 -15.227668,23.35821 24.923891,24.923891 0 0 1 -27.35941,-5.38055 24.923891,24.923891 0 0 1 -5.24841,-27.38507 24.923891,24.923891 0 0 1 23.43146,-15.11472" sodipodi:open="true" transform="matrix(0.71491107,-0.69921539,0.69921539,0.71491107,0,0)"></path><path transform="matrix(0.40676759,-0.91353168,0.91353168,0.40676759,0,0)" sodipodi:open="true" d="m -371.41026,493.37145 a 24.923891,24.923891 0 0 1 -15.22766,23.35821 24.923891,24.923891 0 0 1 -27.35942,-5.38055 24.923891,24.923891 0 0 1 -5.2484,-27.38507 24.923891,24.923891 0 0 1 23.43146,-15.11472" sodipodi:end="4.733122" sodipodi:start="6.2672801" sodipodi:ry="24.923891" sodipodi:rx="24.923891" sodipodi:cy="493.76785" sodipodi:cx="-396.33099" sodipodi:type="arc" id="path7905" style="opacity:1;fill:#004900;fill-opacity:1;fill-rule:nonzero;stroke:#ffffff;stroke-width:20.33586311;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path style="opacity:1;fill:#004900;fill-opacity:1;fill-rule:nonzero;stroke:#ffffff;stroke-width:20.33586311;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path7907" sodipodi:type="arc" sodipodi:cx="167.24132" sodipodi:cy="720.47974" sodipodi:rx="24.923891" sodipodi:ry="24.923891" sodipodi:start="6.2672801" sodipodi:end="4.733122" d="m 192.16206,720.08333 a 24.923891,24.923891 0 0 1 -15.22767,23.35822 24.923891,24.923891 0 0 1 -27.35942,-5.38055 24.923891,24.923891 0 0 1 -5.2484,-27.38508 24.923891,24.923891 0 0 1 23.43146,-15.11472" sodipodi:open="true" transform="matrix(0.88801348,-0.45981742,0.45981742,0.88801348,0,0)"></path><path style="opacity:1;fill:#004900;fill-opacity:1;fill-rule:nonzero;stroke:#ffffff;stroke-width:20.33586311;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path7909" sodipodi:type="arc" sodipodi:cx="-443.66245" sodipodi:cy="566.93292" sodipodi:rx="24.923891" sodipodi:ry="24.923891" sodipodi:start="6.2672801" sodipodi:end="4.733122" d="m -418.74171,566.53652 a 24.923891,24.923891 0 0 1 -15.22766,23.35821 24.923891,24.923891 0 0 1 -27.35942,-5.38055 24.923891,24.923891 0 0 1 -5.2484,-27.38507 24.923891,24.923891 0 0 1 23.43146,-15.11472" sodipodi:open="true" transform="matrix(0.40676759,-0.91353168,0.91353168,0.40676759,0,0)"></path><path transform="matrix(0.88801348,-0.45981742,0.45981742,0.88801348,0,0)" sodipodi:open="true" d="M 112.87851,760.10982 A 24.923891,24.923891 0 0 1 97.650843,783.46804 24.923891,24.923891 0 0 1 70.291428,778.08748 24.923891,24.923891 0 0 1 65.043025,750.70241 24.923891,24.923891 0 0 1 88.474482,735.58769" sodipodi:end="4.733122" sodipodi:start="6.2672801" sodipodi:ry="24.923891" sodipodi:rx="24.923891" sodipodi:cy="760.50623" sodipodi:cx="87.957771" sodipodi:type="arc" id="path7911" style="opacity:1;fill:#004900;fill-opacity:1;fill-rule:nonzero;stroke:#ffffff;stroke-width:20.33586311;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path transform="matrix(0.71491107,-0.69921539,0.69921539,0.71491107,0,0)" sodipodi:open="true" d="m -198.85136,778.22609 a 24.923891,24.923891 0 0 1 -15.22766,23.35822 24.923891,24.923891 0 0 1 -27.35942,-5.38055 24.923891,24.923891 0 0 1 -5.2484,-27.38508 24.923891,24.923891 0 0 1 23.43146,-15.11472" sodipodi:end="4.733122" sodipodi:start="6.2672801" sodipodi:ry="24.923891" sodipodi:rx="24.923891" sodipodi:cy="778.6225" sodipodi:cx="-223.77209" sodipodi:type="arc" id="path7913" style="opacity:1;fill:#004900;fill-opacity:1;fill-rule:nonzero;stroke:#ffffff;stroke-width:20.33586311;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path style="opacity:1;fill:#004900;fill-opacity:1;fill-rule:nonzero;stroke:#ffffff;stroke-width:20.33586311;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path7915" sodipodi:type="arc" sodipodi:cx="434.73495" sodipodi:cy="693.19507" sodipodi:rx="24.923891" sodipodi:ry="24.923891" sodipodi:start="6.2672801" sodipodi:end="4.733122" d="m 459.65569,692.79867 a 24.923891,24.923891 0 0 1 -15.22766,23.35821 24.923891,24.923891 0 0 1 -27.35942,-5.38055 24.923891,24.923891 0 0 1 -5.2484,-27.38508 24.923891,24.923891 0 0 1 23.43146,-15.11472" sodipodi:open="true" transform="matrix(0.99252909,-0.12200825,0.12200825,0.99252909,0,0)"></path><path transform="matrix(0.99252909,-0.12200825,0.12200825,0.99252909,0,0)" sodipodi:open="true" d="m 402.95129,763.65218 a 24.923891,24.923891 0 0 1 -15.22767,23.35821 24.923891,24.923891 0 0 1 -27.35942,-5.38055 24.923891,24.923891 0 0 1 -5.2484,-27.38507 24.923891,24.923891 0 0 1 23.43146,-15.11472" sodipodi:end="4.733122" sodipodi:start="6.2672801" sodipodi:ry="24.923891" sodipodi:rx="24.923891" sodipodi:cy="764.04858" sodipodi:cx="378.03055" sodipodi:type="arc" id="path7917" style="opacity:1;fill:#004900;fill-opacity:1;fill-rule:nonzero;stroke:#ffffff;stroke-width:20.33586311;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path transform="matrix(-6.3399233e-4,-0.9999998,0.9999998,-6.3399233e-4,0,0)" sodipodi:open="true" d="m -612.64371,243.54323 a 24.923891,24.923891 0 0 1 -15.22767,23.35822 24.923891,24.923891 0 0 1 -27.35942,-5.38056 24.923891,24.923891 0 0 1 -5.2484,-27.38507 24.923891,24.923891 0 0 1 23.43146,-15.11472" sodipodi:end="4.733122" sodipodi:start="6.2672801" sodipodi:ry="24.923891" sodipodi:rx="24.923891" sodipodi:cy="243.93964" sodipodi:cx="-637.56445" sodipodi:type="arc" id="path7919" style="opacity:1;fill:#004900;fill-opacity:1;fill-rule:nonzero;stroke:#ffffff;stroke-width:20.33586311;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path style="opacity:1;fill:#004900;fill-opacity:1;fill-rule:nonzero;stroke:#ffffff;stroke-width:20.33586311;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path7921" sodipodi:type="arc" sodipodi:cx="-713.42517" sodipodi:cy="294.9418" sodipodi:rx="24.923891" sodipodi:ry="24.923891" sodipodi:start="6.2672801" sodipodi:end="4.733122" d="m -688.50443,294.5454 a 24.923891,24.923891 0 0 1 -15.22767,23.35821 24.923891,24.923891 0 0 1 -27.35941,-5.38055 24.923891,24.923891 0 0 1 -5.24841,-27.38507 24.923891,24.923891 0 0 1 23.43146,-15.11472" sodipodi:open="true" transform="matrix(-6.3399233e-4,-0.9999998,0.9999998,-6.3399233e-4,0,0)"></path></g><path sodipodi:open="true" d="m 299.10693,504.0845 a 25.182831,16.605751 0 0 1 -9.09474,22.66909 25.182831,16.605751 0 0 1 -34.405,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70453 25.182831,16.605751 0 0 1 34.45814,5.79363" sodipodi:end="5.7459523" sodipodi:start="5.7579084" sodipodi:ry="16.605751" sodipodi:rx="25.182831" sodipodi:cy="512.4115" sodipodi:cx="277.31912" sodipodi:type="arc" id="path8150" style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1"></path><path style="opacity:1;fill:#ffffff;fill-opacity:1;fill-rule:nonzero;stroke:none;stroke-width:2;stroke-linecap:butt;stroke-linejoin:miter;stroke-miterlimit:4;stroke-dasharray:none;stroke-dashoffset:0;stroke-opacity:1" id="path8146" sodipodi:type="arc" sodipodi:cx="311.26236" sodipodi:cy="551.79639" sodipodi:rx="25.182831" sodipodi:ry="16.605751" sodipodi:start="5.7579084" sodipodi:end="5.7459523" d="m 333.05017,543.46939 a 25.182831,16.605751 0 0 1 -9.09475,22.66909 25.182831,16.605751 0 0 1 -34.40499,-5.92936 25.182831,16.605751 0 0 1 8.88907,-22.70454 25.182831,16.605751 0 0 1 34.45813,5.79364" sodipodi:open="true"></path><path sodipodi:nodetypes="cccccccccccccc" inkscape:connector-curvature="0" id="path7925" d="m 516.6047,688.24204 c -52.73589,2.36969 -102.16214,3.15366 -153.69599,-9.29222 -30.14644,-2.81527 -89.07209,17.62409 -151.22045,18.24043 -40.77621,3.18993 -40.91088,-13.40553 -26.3172,-36.91118 21.6316,-34.36529 113.74968,-82.14482 184.8731,-122.46139 -25.89498,-0.71656 -84.21557,-18.11282 -90.95992,-45.95651 -4.82704,-18.87696 0.79237,-41.4212 21.88956,-47.38363 22.09477,-6.31094 27.1909,-8.09312 60.14012,1.75727 11.04193,0.36884 22.92855,13.18244 32.77971,19.42192 13.94675,15.99279 30.80912,28.39192 34.48461,57.04448 -0.52618,12.67655 -1.42799,25.3531 -9.0749,38.02965 -16.12941,16.34856 -53.26996,41.05771 -74.23172,49.9612 19.95456,-6.36344 57.30205,-27.193 76.0467,-36.53897 28.67211,43.74252 61.86991,79.11787 95.28638,114.08895 z" style="fill:#ffffff;fill-opacity:1;fill-rule:evenodd;stroke:#000000;stroke-width:12.43374538;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-opacity:1"></path><path sodipodi:nodetypes="cccccc" inkscape:connector-curvature="0" id="path8013" d="m 332.15963,463.80859 c -2.0633,3.77372 -3.19342,5.76117 -2.60015,11.98626 3.66138,4.2961 6.3329,8.49978 14.35112,3.17095 5.13506,-4.42784 3.87465,-7.4185 3.5526,-11.45212 -2.71798,-6.08634 -2.35002,-8.14417 -6.01211,-9.09432 -4.44266,-0.76019 -6.93522,3.57784 -9.29146,5.38923 z" style="fill:#000000;fill-opacity:1;fill-rule:evenodd;stroke:none;stroke-width:1px;stroke-linecap:butt;stroke-linejoin:miter;stroke-opacity:1"></path><path sodipodi:nodetypes="cccccc" inkscape:connector-curvature="0" id="path8023" d="m 170.11959,432.73817 c -49.27716,-3.16851 -76.028697,-15.68684 -124.124,-22.40093 36.497399,1.18227 53.092334,4.61328 90.22772,1.96764 -39.703398,-13.13911 -37.722801,-16.57217 -74.721624,-31.73972 47.699224,15.81458 57.729804,13.04365 115.251264,20.87043 z" style="fill:#004900;fill-opacity:1;fill-rule:evenodd;stroke:none;stroke-width:1px;stroke-linecap:butt;stroke-linejoin:miter;stroke-opacity:1"></path><path sodipodi:nodetypes="cccccccccccc" inkscape:connector-curvature="0" id="path8057" d="m 355.43728,161.05216 c -8.89355,-6.98662 -9.59582,-15.37975 -1.27539,-25.32218 l -17.7238,15.69452 11.44314,-25.79002 -17.25235,20.0424 4.43279,-25.81406 -10.04286,22.07132 -5.61921,-22.20939 -3.11883,25.64685 -9.29225,-24.27231 c 5.17258,22.57552 -1.07092,29.41761 -7.16183,43.78379 19.50862,-8.96217 36.68135,-13.80182 55.61059,-3.83092 z" style="fill:#ffffff;fill-opacity:1;fill-rule:evenodd;stroke:#ffffff;stroke-width:3.95740938;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-opacity:1"></path><path style="fill:#ffffff;fill-opacity:1;fill-rule:evenodd;stroke:#ffffff;stroke-width:4.41672087;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-opacity:1" d="m 476.48209,173.90322 c -2.1574,-7.05563 -7.246,-12.85503 -15.31819,-17.37574 l 12.77181,-21.93415 -20.51716,16.32578 6.07857,-25.8384 -14.18221,23.83368 -3.36407,-25.43807 -7.17035,24.09418 -11.26618,-20.4065 c -0.99793,9.30908 1.38725,20.21345 -15.8521,21.86397 20.58957,2.74742 57.32318,15.55507 68.81988,24.87525 z" id="path8059" inkscape:connector-curvature="0" sodipodi:nodetypes="ccccccccccc"></path><path sodipodi:nodetypes="cccccccccccc" inkscape:connector-curvature="0" id="path8061" d="m 468.70239,228.51104 c 6.87459,-13.44151 5.91482,-21.66011 8.36903,-32.1547 l 4.74658,29.19349 17.27719,-18.62208 -6.43914,23.71634 25.67798,-12.47712 -15.46014,17.04986 30.2516,1.62062 -23.55754,5.5891 22.5629,12.95349 c -11.79612,-5.72871 -23.72074,-6.61068 -36.55946,7.48809 2.45898,-28.94755 -12.40972,-30.98784 -26.869,-34.35709 z" style="fill:#ffffff;fill-opacity:1;fill-rule:evenodd;stroke:#ffffff;stroke-width:4.35753345;stroke-linecap:butt;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-opacity:1"></path><path sodipodi:nodetypes="cccccccc" inkscape:connector-curvature="0" id="path8075" d="m 539.5,268.86221 -55.5,19 c 11.79595,6.04517 19.02545,9.12832 21.5,20.5 l 34,-10 -35,2 30,-14 -33,4 z" style="fill:#ffffff;fill-opacity:1;fill-rule:evenodd;stroke:#ffffff;stroke-width:4.94639778;stroke-linecap:butt;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-opacity:1"></path><path sodipodi:nodetypes="cccc" inkscape:connector-curvature="0" id="path8077" d="m 527.05025,357.01907 c 12.10273,4.57313 17.1662,8.93217 38.629,8.82526 l -50.629,7.17474 z" style="fill:#ffffff;fill-opacity:1;fill-rule:evenodd;stroke:#ffffff;stroke-width:4.94639778;stroke-linecap:butt;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-opacity:1"></path><path inkscape:transform-center-y="7.0710128" inkscape:transform-center-x="-0.0021016771" sodipodi:nodetypes="cccccccc" inkscape:connector-curvature="0" id="path8079" d="m 489.61541,400.17122 c 20.37552,0.3348 42.00666,-6.0071 62.28389,-9.17153 -17.75955,9.74908 -37.23138,10.93676 -55.93136,15.9837 15.09552,4.81567 29.73523,9.95375 47.82741,15.23816 -18.98592,-1.6999 -37.03034,-6.47218 -51.69548,1.01845 11.11323,5.64014 21.6128,11.38255 41.44868,15.56891 l -72.09571,-2.8777 c 14.26357,-2.36474 31.60642,-26.677 28.16257,-35.75999 z" style="fill:#ffffff;fill-opacity:1;fill-rule:evenodd;stroke:#ffffff;stroke-width:4.94639778;stroke-linecap:butt;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-opacity:1"></path><path sodipodi:nodetypes="cccccccccc" inkscape:connector-curvature="0" id="path8083" d="m 248.15944,267.46725 c 0.45929,-18.04338 0.92943,-20.10773 10.67463,-28.75265 -19.9149,-3.333 -23.14438,-12.72537 -34.54176,-20.81402 l 19.7066,25.42788 -45.77016,-13.98534 36.87041,19.07091 -49.58436,0 41.956,6.35697 c -2.17921,9.57005 -17.0522,9.67245 -32.42054,16.52812 16.21289,-3.92801 40.28411,-10.06734 53.10918,-3.83187 z" style="fill:#ffffff;fill-opacity:1;fill-rule:evenodd;stroke:#ffffff;stroke-width:4.44686604;stroke-linecap:butt;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-opacity:1"></path><path sodipodi:nodetypes="cccc" inkscape:connector-curvature="0" id="path8085" d="m 269.59008,177.54233 c 3.70529,16.00254 4.9128,30.00568 16.65694,43.04806 -7.19359,-3.15789 -8.71477,1.55941 -21.55605,3.34164 6.27848,-15.87721 1.22429,-31.05216 4.89911,-46.3897 z" style="fill:#ffffff;fill-opacity:1;fill-rule:evenodd;stroke:#ffffff;stroke-width:4.26737165;stroke-linecap:butt;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-opacity:1"></path><path style="fill:#ffffff;fill-opacity:1;fill-rule:evenodd;stroke:#ffffff;stroke-width:4.42769051;stroke-linecap:butt;stroke-linejoin:round;stroke-miterlimit:4;stroke-dasharray:none;stroke-opacity:1" d="m 235.24568,293.61492 c -29.53986,-11.7129 -33.18373,-7.38013 -33.18373,-7.38013 l 30.45809,13.03992 z" id="path8152" inkscape:connector-curvature="0" sodipodi:nodetypes="cccc"></path><path style="fill:#000000;fill-opacity:1;fill-rule:evenodd;stroke:#000000;stroke-width:0.45772466px;stroke-linecap:butt;stroke-linejoin:miter;stroke-opacity:1" d="m 99.223295,628.41638 c -20.064961,4.57908 -36.050044,17.48558 -47.198424,26.26311 12.139723,-3.87822 26.670935,-8.53081 39.508313,-9.75625 6.820051,-0.17328 6.596694,-0.21618 5.800845,3.71308 l 15.657701,-38.79225 c -3.41945,3.5821 -8.36187,16.1038 -13.768435,18.57231 z" id="path8154" inkscape:connector-curvature="0" sodipodi:nodetypes="cccccc"></path></g></g></svg>';
  function birdSVG() { return BIRD_SVG; }
  function buildFace(t) {
    var suit = t[1], n = parseInt(t[0], 10), inner = '';
    if (suit === 'm') {
      inner = '<text x="20" y="22" text-anchor="middle" class="mj-num">' + CN_NUM[n] + '</text>' +
        '<text x="20" y="46" text-anchor="middle" class="mj-wan">萬</text>';
    } else if (suit === 'p') {
      if (n === 1) {
        inner = '<circle cx="20" cy="27" r="13" fill="#1c5f9c" stroke="#123c66" stroke-width="1"/>' +
          '<circle cx="20" cy="27" r="9" fill="#c0392b"/>' +
          '<circle cx="20" cy="27" r="5.5" fill="#177245"/>' +
          '<circle cx="20" cy="27" r="2.2" fill="#f5f0e0"/>';
      } else {
        inner = dotLayout(n).map(function (p) {
          return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5.2" fill="#1c5f9c" stroke="#123c66" stroke-width="0.6"/>' +
            '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.1" fill="#c0392b"/>' +
            '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="1.2" fill="#177245"/>';
        }).join('');
      }
    } else if (suit === 's') {
      inner = n === 1 ? birdSVG() : dotLayout(n).map(function (p) { return bambooSVG(p[0], p[1]); }).join('');
    } else {
      var h = L.HONORS[n - 1];
      if (h === '白') {
        inner = '<rect x="9" y="10" width="22" height="34" rx="2" fill="none" stroke="#1c5f9c" stroke-width="2.4"/>';
      } else {
        var color = h === '中' ? '#c0392b' : h === '发' ? '#177245' : '#1c3358';
        inner = '<text x="20" y="39" text-anchor="middle" font-size="27" font-weight="900" fill="' + color +
          '" font-family="KaiTi,STKaiti,SimHei,sans-serif">' + h + '</text>';
      }
    }
    return '<svg class="mj" viewBox="0 0 40 54" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + inner + '</svg>';
  }
  function tileFace(t) {
    if (!FACE_CACHE[t]) FACE_CACHE[t] = buildFace(t);
    return FACE_CACHE[t];
  }

  function $(id) { return document.getElementById(id); }

  /* ---------- 横/竖屏布局切换 ---------- */
  function isLandscapeLayout() {
    if (landscapeMode !== null) return landscapeMode;
    return window.innerWidth > window.innerHeight;
  }
  function applyLayout() {
    var land = isLandscapeLayout();
    document.body.classList.toggle('landscape', land);
    // 同步所有布局切换按钮文字：按钮显示的是「点它要切到的目标布局」
    var label = land ? '竖屏' : '横屏';
    var top = $('btnLayout');
    if (top) top.textContent = label;
    var barBtns = document.querySelectorAll('#actionbar button[data-act="layout"]');
    for (var i = 0; i < barBtns.length; i++) barBtns[i].textContent = label;
    if (typeof fitScreen === 'function') fitScreen();
  }
  function toggleLayout() {
    landscapeMode = !isLandscapeLayout();
    applyLayout();
  }
  window.toggleLayout = toggleLayout;

  function log(msg) {
    if (!S) return;
    S.log.unshift(msg);
    if (S.log.length > 40) S.log.pop();
    renderLog();
  }
  function renderLog() {
    // 显示全部日志（信息栏可滚动），最新的在最上面
    $('log').innerHTML = S.log.map(function (m) { return '<div>' + m + '</div>'; }).join('');
  }

  function newGame(opts) {
    opts = opts || {};
    resetUndo();
    var scores = opts.scores || MATCH.scores.slice();
    var dealer = (opts.dealer === undefined) ? MATCH.dealer : opts.dealer;
    MATCH.scores = scores.slice();
    MATCH.dealer = dealer;
    clearTimeout(timer);
    generation++;
    SND.flush(); // 新一局：清掉上一局尚未播完的声音
    var wall = L.shuffle(L.buildWall());
    S = {
      wall: wall,
      players: scores.map(function (sc, i) {
        return { name: NAMES[i], hand: [], melds: [], discards: [], ready: false, wait: null, score: sc, lastDrawn: null };
      }),
      dealer: dealer, turn: dealer, phase: 'play', bao: null, firstReady: null,
      lastDiscard: null, pending: null, hint: null, log: [], base: 1,
      kongRecords: [],
      nextDealer: dealer, matchOver: false // 庄家轮换：胡牌者连庄，他人胡牌则下一家坐庄
    };
    for (var p = 0; p < 4; p++) for (var k = 0; k < 13; k++) S.players[p].hand.push(S.wall.pop());
    for (var q = 0; q < 4; q++) S.players[q].hand = L.sortTiles(S.players[q].hand);
    log('新一局开始 · 庄家：' + NAMES[dealer] + '（' + scores.join(' / ') + ' 分）');
    beginTurn(dealer);
  }

  // 一局结束后的「再来一局」：分数累计、按庄家规则轮换；负分则整场结束，只能重新开局
  function startNextRound() {
    if (!S) { newGame(); return; }
    if (S.matchOver) { MATCH = freshMatch(); newGame(); log('重新开局：四家各 ' + START_SCORE + ' 分'); return; }
    var scores = S.players.map(function (p) { return p.score; });
    if (S.phase === 'over') {
      newGame({ scores: scores, dealer: S.nextDealer });
    } else {
      newGame({ scores: scores, dealer: S.dealer }); // 局中手动重新发牌：比分与庄家不变
    }
  }

  /* ---------- 回合流程 ---------- */
  function beginTurn(idx) {
    if (S.phase !== 'play') return;
    S.turn = idx;
    S.hint = null;
    var p = S.players[idx];
    if (S.wall.length <= DEAD_WALL) { finishDraw(); return; }
    var d = S.wall.pop();
    p.hand.push(d);
    p.hand = L.sortTiles(p.hand);
    p.lastDrawn = d;
    log(p.name + ' 摸牌');
    afterDraw(idx);
  }

  function afterDraw(idx) {
    if (S.phase !== 'play') return;
    var p = S.players[idx];
    if (S.bao && p.ready && p.lastDrawn === S.bao.tile) { winGame(idx, 'mobao', p.lastDrawn, null); return; }
    if (p.ready) {
      if (L.validWin(p.hand, p.melds, p.lastDrawn, idx)) { winGame(idx, 'zimo', p.lastDrawn, null); return; }
      doDiscard(idx, L.aiDiscard(p.hand, p.melds, idx).tile);
      return;
    }
    render();
    if (idx === 0) renderHumanActions();
    else later(function () { aiTurn(idx); }, 360);
  }

  function aiTurn(idx) {
    if (S.phase !== 'play' || S.turn !== idx) return;
    var p = S.players[idx];
    if (L.validWin(p.hand, p.melds, p.lastDrawn, idx)) { winGame(idx, 'zimo', p.lastDrawn, null); return; }
    // AI 摸牌后：先暗杠，再补杠（概率性，避免每把都杠影响练习节奏）
    var con = L.concealedKongOptions(p.hand, p.melds);
    if (con.length && Math.random() < 0.7) { doKong(idx, con[0], 'concealed'); return; }
    var add = L.addedKongOptions(p.hand, p.melds);
    if (add.length && Math.random() < 0.7) { doKong(idx, add[0], 'added'); return; }
    var choice = L.aiDiscard(p.hand, p.melds, idx);
    if (choice.ready && L.hasOpenMeld(p.melds, idx)) {
      declareReady(idx, choice.wait);
      if (S.phase !== 'play') return;
    }
    doDiscard(idx, choice.tile);
  }

  function doDiscard(idx, tile) {
    var p = S.players[idx];
    var ix = p.hand.indexOf(tile);
    if (ix < 0) return;
    p.hand.splice(ix, 1);
    p.hand = L.sortTiles(p.hand);
    p.discards.push(tile);
    p.lastDrawn = null;
    S.lastDiscard = { from: idx, tile: tile };
    log(p.name + ' 打出 ' + L.tileText(tile));
    sfxTile(tile); // 风格C：打牌报出真实牌名
    checkBaoExhaust();
    if (S.phase !== 'play') return;
    resolveClaims(idx, tile);
  }

  function resolveClaims(from, tile) {
    var order = [(from + 1) % 4, (from + 2) % 4, (from + 3) % 4];
    var claims = [];
    order.forEach(function (idx) {
      var p = S.players[idx];
      // 已报听玩家：只响应胡牌（且只胡自己报听的那张），报听后不得再吃/碰/杠
      if (p.ready) {
        if (p.wait === tile) claims.push({ idx: idx, win: true, kong: false, pong: false, chows: [] });
        return;
      }
      var win = L.validWin(p.hand.concat([tile]), p.melds, tile, idx);
      var kong = L.canOpenKong(p.hand, tile, p.melds);
      var pong = L.canPong(p.hand, tile, p.melds);
      var chows = idx === (from + 1) % 4 ? L.chowOptions(p.hand, tile, p.melds) : [];
      if (win || kong || pong || chows.length) {
        // 吃牌保留全部组合，供"既可吃又可碰"时逐一列出
        claims.push({ idx: idx, win: win, kong: kong, pong: pong, chows: chows });
      }
    });
    // 优先级：胡 > 碰/杠（同级按出牌后逆时针顺序） > 吃
    var winner = claims.find(function (c) { return c.win; }) ||
      claims.find(function (c) { return c.kong || c.pong; }) ||
      claims.find(function (c) { return c.chows.length; });
    if (!winner) { beginTurn((from + 1) % 4); return; }
    if (winner.idx === 0) {
      S.pending = { from: from, tile: tile, claim: winner, rest: claims.filter(function (c) { return c.idx !== 0; }) };
      render();
      renderClaimActions();
      return;
    }
    $('actionbar').innerHTML = '';
    later(function () { applyClaim(winner, from, tile); }, 280);
  }

  function applyClaim(c, from, tile) {
    if (S.phase !== 'play') return;
    if (c.win) { winGame(c.idx, 'dianpao', tile, from); return; }
    if (c.kong) { doKong(c.idx, tile, 'open', from); return; }
    applyMeld(c.idx, c.pong ? 'pong' : 'chow', tile, from, c.chows[0]);
  }

  function applyMeld(idx, type, tile, from, chowTiles) {
    var p = S.players[idx], tiles;
    if (type === 'pong') {
      tiles = [tile, tile, tile];
      for (var k = 0; k < 2; k++) p.hand.splice(p.hand.indexOf(tile), 1);
    } else {
      tiles = chowTiles;
      for (var i = 0; i < tiles.length; i++) {
        if (tiles[i] !== tile) p.hand.splice(p.hand.indexOf(tiles[i]), 1);
      }
    }
    p.melds.push({ type: type, tiles: tiles, from: from });
    // 被打出的牌已从弃牌堆移入副露，避免重复计数（牌张守恒 + 宝牌公开数准确）
    var di = S.players[from] ? S.players[from].discards.lastIndexOf(tile) : -1;
    if (di >= 0) S.players[from].discards.splice(di, 1);
    p.hand = L.sortTiles(p.hand);
    S.turn = idx; // 吃碰后由该玩家出牌
    log(p.name + (type === 'pong' ? ' 碰 ' : ' 吃 ') + L.tileText(tile));
    sfx(type === 'pong' ? 'pong' : 'chow');
    S.pending = null;
    checkBaoExhaust(); // 吃碰亮出宝牌也计入
    if (S.phase !== 'play') return;
    render();
    if (idx === 0) {
      renderHumanActions();
    } else {
      later(function () {
        var choice = L.aiDiscard(p.hand, p.melds, idx);
        if (choice.ready && L.hasOpenMeld(p.melds, idx)) {
          declareReady(idx, choice.wait);
          if (S.phase !== 'play') return;
        }
        doDiscard(idx, choice.tile);
      }, 320);
    }
  }

  /* kind: concealed 暗杠（手里4张） / added 补杠（已碰+手里第4张） / open 明杠（对手打出+手里3张） */
  function doKong(idx, tile, kind, from) {
    var p = S.players[idx], ix, k;
    if (kind === 'added') {
      // 手里去掉摸到的第 4 张，把已有的碰升级成杠
      ix = p.hand.indexOf(tile);
      if (ix >= 0) p.hand.splice(ix, 1);
      var meld = null;
      for (k = 0; k < p.melds.length; k++) {
        if (p.melds[k].type === 'pong' && p.melds[k].tiles[0] === tile) { meld = p.melds[k]; break; }
      }
      if (!meld) return;
      meld.type = 'kong';
      meld.tiles = [tile, tile, tile, tile];
      log(p.name + ' 补杠 ' + L.tileText(tile));
      recordKong(idx, 'added', tile);
    } else if (kind === 'open') {
      // 对手打出的牌进杠，手里去掉 3 张，杠后由该玩家出牌
      for (k = 0; k < 3; k++) {
        ix = p.hand.indexOf(tile);
        if (ix >= 0) p.hand.splice(ix, 1);
      }
      p.melds.push({ type: 'kong', tiles: [tile, tile, tile, tile], from: from });
      // 被明杠的牌已从对手弃牌堆移入副露
      var odi = S.players[from] ? S.players[from].discards.lastIndexOf(tile) : -1;
      if (odi >= 0) S.players[from].discards.splice(odi, 1);
      S.turn = idx;
      log(p.name + ' 明杠 ' + L.tileText(tile));
      recordKong(idx, 'open', tile);
    } else {
      // 暗杠：手里 4 张一次去掉
      for (k = 0; k < 4; k++) {
        ix = p.hand.indexOf(tile);
        if (ix >= 0) p.hand.splice(ix, 1);
      }
      p.melds.push({ type: 'kong', tiles: [tile, tile, tile, tile], from: idx, concealed: true });
      log(p.name + ' 暗杠 ' + L.tileText(tile) + '（暗杠不算开门）');
      recordKong(idx, 'concealed', tile);
    }
    p.hand = L.sortTiles(p.hand);
    sfx('kong'); // 暗杠/补杠/明杠：按钮按下即报「杠」，与吃碰一样走串行队列
    S.pending = null;
    checkBaoExhaust(); // 杠亮出的牌也算公开
    if (S.phase !== 'play') return;
    // 杠后从牌墙补一张（牌墙见底则不再补）
    if (S.wall.length <= DEAD_WALL) {
      p.lastDrawn = null;
      render();
      if (idx === 0) renderHumanActions();
      else later(function () { doDiscard(idx, L.aiDiscard(p.hand, p.melds, idx).tile); }, 320);
      return;
    }
    var d = S.wall.pop();
    p.hand.push(d);
    p.hand = L.sortTiles(p.hand);
    p.lastDrawn = d;
    log(p.name + ' 杠后补牌');
    afterDraw(idx);
  }

  function declareReady(idx, wait) {
    var p = S.players[idx];
    if (p.ready) return;
    p.ready = true;
    p.wait = wait;
    log(p.name + ' 报夹听'); // 现实麻将不报听哪张，避免别人知道后不点炮
    sfx('ready'); // 「听」读第四声 tìng
    if (S.firstReady === null) {
      S.firstReady = idx;
      rollBao(false);
    }
    if (S.bao && S.bao.tile === wait) {
      log('宝牌正是听牌 → 冲宝！');
      winGame(idx, 'chongbao', wait, null);
    }
  }

  function rollBao(force) {
    if (!S.wall.length) return;
    var t = S.wall[Math.floor(Math.random() * S.wall.length)];
    S.bao = { tile: t, owner: S.firstReady };
    log((force ? '宝牌四张已全部现面，听牌者重新摸宝' : '掷骰定宝') + '：宝牌 ' + L.tileText(t) + '（剩余 ' + baoRemaining() + ' 张）');
    // 重新摸宝后若新宝正好是听牌者的夹张 → 冲宝胡
    if (force && S.firstReady !== null) {
      var rp = S.players[S.firstReady];
      if (rp.ready && rp.wait === t) { winGame(S.firstReady, 'chongbao', t, null); return; }
    }
  }

  /* 宝牌共 4 张。统计还在牌墙里、能继续摸到的张数。
     公开=打出(所有弃牌)或吃碰杠亮出(所有副露)。当公开数达到 3 张，
     加上定宝时翻出的那张，四张都在明面、牌墙无宝可摸 → 由听牌者重新摸宝。 */
  function baoExposedCount() {
    if (!S.bao) return 0;
    var t = S.bao.tile, n = 0;
    for (var p = 0; p < 4; p++) {
      var pl = S.players[p];
      for (var i = 0; i < pl.discards.length; i++) if (pl.discards[i] === t) n++;
      for (var k = 0; k < pl.melds.length; k++) {
        for (var j = 0; j < pl.melds[k].tiles.length; j++) if (pl.melds[k].tiles[j] === t) n++;
      }
    }
    return n;
  }
  function baoRemaining() {
    if (!S.bao) return 0;
    var n = 0;
    for (var i = 0; i < S.wall.length; i++) if (S.wall[i] === S.bao.tile) n++;
    return n;
  }
  function checkBaoExhaust() {
    if (!S.bao || S.phase !== 'play') return;
    // 判据：公开出现达 3 张 或 牌墙已无此宝牌 → 四张全现，摸不到宝
    var exposed = baoExposedCount(), remain = baoRemaining();
    if (exposed >= 3 || remain === 0) {
      log('宝牌 ' + L.tileText(S.bao.tile) + ' 四张已全现（公开 ' + exposed + ' + 定宝 1），听牌者重新摸宝');
      rollBao(true);
    }
  }

  /* v2.6.0 杠分：每个杠固定 1 分，不参与加番。
     胡牌者自己的杠（明/暗都算）→ 三家各多付 1 分；
     付款方自己的暗杠 → 该家多付 1 分，明杠不多付。荒庄不计。 */
  function recordKong(idx, kind, tile) {
    S.kongRecords.push({ idx: idx, kind: kind, tile: tile, unit: 1 });
    var kn = { concealed: '暗杠', added: '补杠', open: '明杠' }[kind];
    log(S.players[idx].name + kn + ' ' + L.tileText(tile) + ' · 每杠 1 分记账');
  }

  /* ---------- v2.6.0 计分 ----------
     番即倍数：得分 = 2^(番-1) 分。基础 1 番（只能夹胡，夹胡即基础番）。
     加番：自摸 +1；点炮 +1（只加给放炮者，其他两家比放炮者少一番）；
           胡牌者是庄时三家各 +1（分数翻倍）；别人胡牌时庄家作为付款方再 +1；
           付款方没开门 +1；冲宝 +2、摸宝 +1（其余宝牌胡不加番）。
     杠分为固定分、不加番，按每个杠累加。自摸与点炮都是三家都付。 */
  function pKongs(pl, idx) {
    var total = 0, concealed = 0;
    for (var i = 0; i < pl.melds.length; i++) {
      var m = pl.melds[i];
      if (m.type !== 'kong') continue;
      total++;
      if (m.from === idx) concealed++; // 暗杠的 from 是自己；明杠/补杠的 from 是别人
    }
    return { total: total, concealed: concealed };
  }
  function isClosed(pl, idx) {
    // 没开门 = 没有吃/碰/明杠/补杠；暗杠不算开门（与胡牌判定同一口径）
    return !L.hasOpenMeld(pl.melds, idx);
  }
  function settleList(idx, type, from) {
    var wk = pKongs(S.players[idx], idx);
    var selfDraw = (type === 'zimo' || type === 'mobao');
    var dealerWin = (idx === S.dealer);
    var shooter = (type === 'dianpao' && from !== null && from !== undefined) ? from : null;
    var typeFan = type === 'chongbao' ? 2 : (type === 'mobao' ? 1 : 0);
    var out = [];
    for (var i = 0; i < 4; i++) {
      if (i === idx) { out.push(null); continue; }
      var pl = S.players[i], pk = pKongs(pl, i), closed = isClosed(pl, i);
      var fan = 1 + typeFan;
      if (selfDraw) fan++;
      if (shooter !== null && i === shooter) fan++;
      if (dealerWin) fan++;
      if (!dealerWin && i === S.dealer) fan++;
      if (closed) fan++;
      var unit = Math.pow(2, fan - 1);
      var kongExtra = wk.total + pk.concealed;
      out.push({ idx: i, fan: fan, unit: unit, kongExtra: kongExtra,
        pay: unit + kongExtra, closed: closed, concealed: pk.concealed });
    }
    return { list: out, winnerKongs: wk.total, selfDraw: selfDraw, shooter: shooter, typeFan: typeFan };
  }

  function winGame(idx, type, tile, from) {
    S.phase = 'over';
    clearTimeout(timer);
    generation++;
    sfx('win');
    sfx('victory'); // 胡牌语音后接 3 秒欢快庆祝音效（同一串行队列，不叠音）
    var p = S.players[idx];
    var names = { jian: '夹胡', dianpao: '点炮胡', zimo: '自摸', chongbao: '冲宝胡', mobao: '摸宝胡' };
    var st = settleList(idx, type, from);
    var msg = (type === 'zimo' ? '自摸 ' : names[type] + ' ') + L.tileText(tile) +
      (st.shooter !== null ? '（' + S.players[st.shooter].name + '放炮）' : '');
    var gain = 0;
    st.list.forEach(function (x) {
      if (!x) return;
      S.players[x.idx].score -= x.pay;
      gain += x.pay;
    });
    p.score += gain;
    log(p.name + ' ' + msg + ' · 共 +' + gain + ' 分');
    st.list.forEach(function (x) {
      if (!x) return;
      log('  ' + NAMES[x.idx] + '：' + x.fan + '番 ' + x.unit + '分' +
        (x.kongExtra ? ' + 杠分 ' + x.kongExtra + '分' : '') + ' = 扣 ' + x.pay + '分' +
        (x.closed ? '（没开门）' : ''));
    });
    // 轮流坐庄：胡牌者连庄，别人胡牌则庄家下移一家
    S.nextDealer = (idx === S.dealer) ? S.dealer : (S.dealer + 1) % 4;
    log('庄家下一局：' + NAMES[S.nextDealer] + (S.nextDealer === S.dealer ? '（连庄）' : '（掉庄）'));
    // 任一家分数为负 → 整场游戏结束
    var bankrupt = S.players.filter(function (pl) { return pl.score < 0; });
    if (bankrupt.length) {
      S.matchOver = true;
      MATCH.over = true;
      log('游戏结束：' + bankrupt.map(function (pl) { return pl.name + ' ' + pl.score + ' 分'; }).join('、') + '（负分）');
    }
    render();
    renderEnd(p, names[type], null, gain, st);
  }

  function finishDraw() {
    S.phase = 'over';
    clearTimeout(timer);
    generation++;
    S.nextDealer = S.dealer; // 荒庄连庄
    log('牌墙剩 7 墩，荒庄流局 · 庄家连庄');
    render();
    renderEnd(null, '荒庄', null, 0);
  }

  /* ---------- 渲染 ---------- */
  function tileHTML(t, cls) {
    cls = cls || '';
    return '<span class="tile ' + t[1] + ' ' + cls + '">' + tileFace(t) + '</span>';
  }

  // 作弊模式：牌墙提示。wall 数组尾部为下一张要摸的牌（pop 摸牌）。
  // part='next' 返回接下来的5张（按摸牌先后），part='tail' 返回牌墙开头/最后的5张。
  function wallPeekHTML(part) {
    if (!cheatMode || !S || !S.wall.length) return '';
    var tiles = part === 'next' ? S.wall.slice(-5).reverse() : S.wall.slice(0, 5);
    if (!tiles.length) return '';
    var label = part === 'next' ? '接下来摸' : '牌墙末尾';
    var cls = part === 'next' ? 'peek-next' : 'peek-tail';
    return '<div class="wallpeek ' + cls + '"><span class="wp-label">' + label + '</span>' +
      '<span class="wp-tiles">' + tiles.map(function (t) {
        return '<span data-t="' + t + '" class="tile ' + t[1] + ' peek">' + tileFace(t) + '</span>';
      }).join('') + '</span></div>';
  }

  // 是否公开该玩家手牌：作弊模式，或牌局已结束
  function handRevealed(idx) { return cheatMode || S.phase === 'over' || idx === 0; }

  function seatHTML(idx) {
    var p = S.players[idx];
    var active = idx === S.turn && S.phase === 'play';
    var h = '<div class="seatname">' + p.name +
      ' <span class="pscore' + (p.score < 0 ? ' neg' : '') + '">' + p.score + '</span>' +
      (active ? ' <span class="dot">●</span>' : '') +
      (p.ready ? ' <span class="ready">听</span>' : '') + '</div>';
    if (handRevealed(idx)) {
      h += '<div class="hand">' + p.hand.map(function (t) {
        var cls = (idx === 0 ? 'mine' : 'revealed') + (idx === 0 && t === p.lastDrawn ? ' drawn' : '') +
          (S.hint && S.hint.indexOf(t) >= 0 ? ' hint' : '');
        return '<span ' + (idx === 0 ? 'data-t="' + t + '" ' : '') + 'class="tile ' + t[1] + ' ' + cls + '">' + tileFace(t) + '</span>';
      }).join('') + '</div>';
    } else {
      h += '<div class="hand">' + p.hand.map(function () { return '<span class="tile back"></span>'; }).join('') + '</div>';
    }
    if (p.melds.length) {
      h += '<div class="melds">' + p.melds.map(function (m) {
        return '<span class="meld">' + m.tiles.map(function (t) { return tileHTML(t); }).join('') + '</span>';
      }).join('') + '</div>';
    }
    if (p.discards.length) {
      // 弃牌完整显示：一行放满后 flex-wrap 自动换成下一行
      h += '<div class="discards">' + p.discards.map(function (t) { return tileHTML(t, 'small'); }).join('') + '</div>';
    }
    return h;
  }

  function render() {
    if (!S) return;
    [2, 3, 1, 0].forEach(function (i) { $('seat' + i).innerHTML = seatHTML(i); });
    var hands = $('seat0').querySelectorAll('.tile.mine');
    for (var i = 0; i < hands.length; i++) {
      hands[i].onclick = function (e) {
        humanAction({ act: 'discard', t: e.currentTarget.getAttribute('data-t') });
      };
    }
    var p0 = S.players[0];
    var wallDun = Math.max(0, Math.ceil((S.wall.length - DEAD_WALL + 1) / 2));
    var peekTop = wallPeekHTML('next');
    var peekBottom = wallPeekHTML('tail');
    $('center').innerHTML =
      peekTop +
      '<div class="wallinfo">牌墙 <b>' + wallDun + '</b> 墩</div>' +
      '<div class="baobox"><span>宝牌' + (S.bao ? ' · 剩 ' + baoRemaining() + ' 张' : '') + '</span>' +
      (S.bao ? tileHTML(S.bao.tile, 'bao') : '<span style="font-size:11px">未定宝</span>') + '</div>' +
      '<div class="turninfo">' + (S.phase === 'play' ? '轮到 ' + S.players[S.turn].name : '本局结束') + '</div>' +
      '<div class="waitinfo">' + (p0.ready ? '你听 ' + L.tileText(p0.wait) : '') + '</div>' +
      peekBottom;
    syncCheatMenuUI(); // 同步「作弊模式」父按钮 / 明牌 / 回退 状态
    if (S.phase === 'play' && S.turn !== 0 && !S.pending) $('actionbar').innerHTML = '';
  }

  function bindActions() {
    var bar = $('actionbar');
    bar.querySelectorAll('button').forEach(function (b) {
      b.onclick = function () {
        var d = {};
        Array.prototype.forEach.call(b.attributes, function (a) {
          if (a.name.indexOf('data-') === 0) d[a.name.slice(5)] = a.value;
        });
        humanAction(d, b);
      };
    });
  }

  function renderHumanActions() {
    var p = S.players[0], html = '';
    if (L.validWin(p.hand, p.melds, p.lastDrawn, 0)) html += '<button class="primary" data-act="zimo">胡 · 自摸</button>';
    var readyChoice = null;
    if (!p.ready && L.hasOpenMeld(p.melds, 0)) {
      var uniq = L.unique(p.hand);
      for (var u = 0; u < uniq.length; u++) {
        var tt = uniq[u], ix = p.hand.indexOf(tt);
        var rest = p.hand.slice(); rest.splice(ix, 1);
        var ww = L.getWaits(rest, p.melds, 0);
        if (ww.length === 1) { readyChoice = { tile: tt, wait: ww[0] }; break; }
      }
    }
    if (readyChoice) html += '<button data-act="ready" data-t="' + readyChoice.tile + '">报夹听 · 听 ' + L.tileText(readyChoice.wait) + '（打 ' + L.tileText(readyChoice.tile) + '）</button>';
    if (!S.bao && L.hasOpenMeld(p.melds, 0) && !p.ready) {
      // 首听定宝，未听前无法定宝
    }
    if (!p.ready) {
      // 暗杠：手里摸齐 4 张
      L.concealedKongOptions(p.hand, p.melds).forEach(function (t) {
        html += '<button data-act="kong" data-kind="concealed" data-t="' + t + '">暗杠 ' + L.tileText(t) + '</button>';
      });
      // 补杠：已经碰过，手里又摸到第 4 张
      L.addedKongOptions(p.hand, p.melds).forEach(function (t) {
        html += '<button data-act="kong" data-kind="added" data-t="' + t + '">补杠 ' + L.tileText(t) + '</button>';
      });
    }
    html += '<button class="ghost" data-act="hint">提示出牌</button>';
    // v2.8.0：「作弊模式」改为父按钮，点击展开子按钮「明牌 / 回退」
    html += '<button class="' + ((cheatMode || cheatMenuOpen()) ? 'primary' : 'ghost') + '" data-act="cheat">作弊模式</button>';
    html += '<button class="ghost" data-act="stats">统计</button>';
    html += '<button class="ghost util-sep" data-act="settings">⚙ 设置</button>';
    $('actionbar').innerHTML = html;
    bindActions();
  }

  function renderClaimActions() {
    var pe = S.pending, c = pe.claim, html = '<div class="claimtitle">' +
      S.players[pe.from].name + ' 打出 ' + L.tileText(pe.tile) + '</div>';
    if (c.win) html += '<button class="primary" data-act="claim-win">胡 · 点炮</button>';
    if (c.kong) html += '<button data-act="claim-kong">杠</button>';
    if (c.pong) html += '<button data-act="claim-pong">碰</button>';
    // 每种吃法单独列一个按钮，方便一眼比较
    c.chows.forEach(function (combo, i) {
      html += '<button data-act="claim-chow" data-chow="' + i + '">吃 ' +
        combo.map(L.tileText).join('') + '</button>';
    });
    html += '<button class="ghost" data-act="stats">统计</button>';
    html += '<button class="ghost util-sep" data-act="settings">⚙ 设置</button>';
    // 「过」固定在最右且带额外留白，远离吃/碰/胡，避免误触
    html += '<button class="ghost pass-sep" data-act="pass">过</button>';
    $('actionbar').innerHTML = html;
    bindActions();
  }

  function renderEnd(p, name, r, gain, settle) {
    var html;
    if (S.matchOver) {
      var bust = S.players.filter(function (pl) { return pl.score < 0; })
        .map(function (pl) { return pl.name + ' ' + pl.score; }).join('、');
      html = '<div class="endmsg">游戏结束 · ' + bust + ' 分为负</div>';
    } else if (!p) {
      html = '<div class="endmsg">荒庄流局 · 庄家连庄（杠分不计）</div>';
    } else {
      var who = p === S.players[0] ? '你胡牌！' : p.name + ' 胡牌';
      var detail = settle ? settle.list.filter(Boolean).map(function (x) {
        return NAMES[x.idx] + ' ' + x.fan + '番 ' + x.pay + '分';
      }).join(' / ') : '';
      html = '<div class="endmsg">' + who + ' · ' + name + ' · +' + gain + ' 分' +
        (detail ? '（' + detail + '）' : '') + '</div>';
    }
    var totals = S.players.map(function (pl) { return pl.score; });
    html += '<div class="claimtitle">总分 · 你 ' + totals[0] + ' / 下 ' + totals[1] + ' / 对 ' + totals[2] + ' / 上 ' + totals[3] + '</div>';
    html += '<button class="primary" data-act="' + (S.matchOver ? 'restart' : 'new') + '">' +
      (S.matchOver ? '重新开局（各 ' + START_SCORE + ' 分）' : '再来一局') + '</button>';
    html += '<button class="ghost" data-act="stats">统计</button>';
    html += '<button class="ghost util-sep" data-act="settings">⚙ 设置</button>';
    $('actionbar').innerHTML = html;
    bindActions();
  }

  /* ---------- v2.8.0 回退（事务式快照，最多 10 步） ----------
     在每次「玩家操作」真正改变牌局前保存整局快照（含分数/庄家/日志）；
     回退时弹出最近一步并恢复，连续按可逐步往前回退。
     吃/碰/明杠以及随后的同回合出牌视为同一步操作（suppressUndo 标记）。 */
  function cloneSnap(o) { return JSON.parse(JSON.stringify(o)); }
  function resetUndo() {
    undoStack = [];
    suppressUndo = false;
    if (cheatMenuEl) cheatMenuEl.classList.remove('open');
    syncCheatMenuUI();
  }
  function pushUndo() {
    if (!S || S.phase !== 'play') return;
    var humanClaim = S.pending && S.pending.claim && S.pending.claim.idx === 0;
    if (!humanClaim && S.turn !== 0) return;
    undoStack.push({ s: cloneSnap(S), m: cloneSnap(MATCH) });
    if (undoStack.length > MAX_UNDO) undoStack.shift(); // 最多保留 10 步
    syncCheatMenuUI();
  }
  function undo() {
    if (!undoStack.length) return false;
    var snap = undoStack.pop();
    if (timer) { clearTimeout(timer); timer = null; }
    generation++; // 让旧的 AI 定时与音效回调全部失效
    try { SND.flush(); } catch (e) {}
    S = cloneSnap(snap.s);
    MATCH = cloneSnap(snap.m);
    suppressUndo = false;
    S.hint = null;
    renderLog();
    render();
    if (S.phase === 'play') {
      var humanClaim = S.pending && S.pending.claim && S.pending.claim.idx === 0;
      if (humanClaim) renderClaimActions();
      else if (S.turn === 0) renderHumanActions();
      else later(function () { if (S.phase === 'play' && S.turn !== 0 && !S.pending) aiTurn(S.turn); }, 300);
    }
    syncCheatMenuUI();
    return true;
  }

  /* ---------- 玩家操作 ---------- */
  function humanAction(d, el) {
    var p = S.players[0];
    if (!p) return;
    function beginTx() {
      if (suppressUndo) suppressUndo = false;
      else pushUndo();
    }
    switch (d.act) {
      case 'discard':
        if (S.phase !== 'play' || S.turn !== 0 || S.pending) return;
        if (p.hand.indexOf(d.t) < 0) return;
        beginTx();
        S.hint = null;
        doDiscard(0, d.t);
        break;
      case 'zimo':
        if (S.phase !== 'play') return;
        beginTx();
        winGame(0, 'zimo', p.lastDrawn, null);
        break;
      case 'ready': {
        if (S.phase !== 'play' || p.ready) return;
        var ix = p.hand.indexOf(d.t);
        if (ix < 0) return;
        var wait = d.wait || L.getWaits(p.hand.slice(0, ix).concat(p.hand.slice(ix + 1)), p.melds, 0)[0];
        beginTx();
        declareReady(0, wait);
        if (S.phase !== 'play') return;
        doDiscard(0, d.t);
        break;
      }
      case 'kong':
        if (S.phase !== 'play' || S.turn !== 0 || S.pending) return;
        beginTx();
        suppressUndo = true; // 杠 + 补牌 + 随后出牌合并为一步回退
        doKong(0, d.t, d.kind || 'concealed');
        break;
      case 'hint': {
        var c = L.aiDiscard(p.hand, p.melds, 0);
        S.hint = [c.tile];
        log('提示：可考虑打出 ' + L.tileText(c.tile));
        render();
        renderHumanActions();
        break;
      }
      case 'claim-win':
        if (S.phase !== 'play' || !S.pending || !S.pending.claim || !S.pending.claim.win) return;
        beginTx();
        winGame(0, 'dianpao', S.pending.tile, S.pending.from);
        break;
      case 'claim-pong':
        if (S.phase !== 'play' || !S.pending || !S.pending.claim || !S.pending.claim.pong) return;
        beginTx();
        suppressUndo = true; // 碰 + 随后出牌合并为一步
        applyMeld(0, 'pong', S.pending.tile, S.pending.from, null);
        break;
      case 'claim-kong':
        if (S.phase !== 'play' || !S.pending || !S.pending.claim || !S.pending.claim.kong) return;
        beginTx();
        suppressUndo = true; // 明杠 + 补牌 + 随后出牌合并为一步
        doKong(0, S.pending.tile, 'open', S.pending.from);
        break;
      case 'claim-chow': {
        if (S.phase !== 'play' || !S.pending || !S.pending.claim || !S.pending.claim.chows || !S.pending.claim.chows.length) return;
        var ci = parseInt(d.chow, 10) || 0;
        if (ci < 0 || ci >= S.pending.claim.chows.length) return;
        beginTx();
        suppressUndo = true; // 吃 + 随后出牌合并为一步
        applyMeld(0, 'chow', S.pending.tile, S.pending.from, S.pending.claim.chows[ci]);
        break;
      }
      case 'pass': {
        if (S.phase !== 'play' || !S.pending) return;
        beginTx();
        suppressUndo = false;
        var rest = S.pending.rest, from = S.pending.from, tile = S.pending.tile;
        S.pending = null;
        render();
        if (rest.length) {
          var w = rest.find(function (c) { return c.win; }) ||
            rest.find(function (c) { return c.kong || c.pong; }) ||
            rest.find(function (c) { return c.chows.length; });
          later(function () { applyClaim(w, from, tile); }, 200);
        } else beginTurn((from + 1) % 4);
        break;
      }
      case 'new':
        startNextRound();
        break;
      case 'restart':
        MATCH = freshMatch();
        newGame();
        log('重新开局：四家各 ' + START_SCORE + ' 分');
        break;
      case 'cheat':
        // 父按钮：展开/收起「明牌 / 回退」子按钮
        toggleCheatMenu(el || document.querySelector('#actionbar button[data-act="cheat"]') || $('btnCheat'));
        break;
      case 'reveal':
        // 原子按钮「作弊模式」的功能：公开所有玩家手牌 + 牌墙前后预览
        cheatMode = !cheatMode;
        S.hint = null;
        render();
        if (S.phase === 'play' && S.turn === 0 && !S.pending) renderHumanActions();
        log(cheatMode ? '明牌已开启：所有玩家手牌公开，并显示牌墙预览' : '明牌已关闭');
        syncCheatMenuUI();
        break;
      case 'undo':
        undo();
        break;
      case 'rules':
        openAbout('rules');
        break;
      case 'about':
        openAbout();
        break;
      case 'stats':
        if (window.MJStats) window.MJStats.open();
        break;
      case 'layout':
        toggleLayout();
        break;
      case 'settings':
        toggleSettings();
        break;
    }
  }

  /* ---------- 启动 ---------- */
  window.MJState = function () { return S; }; // 便于调试/自动化测试
  // 仅供自动化测试驱动内部流程，不影响正常游玩
  window.MJTest = {
    render: function () { render(); },
    renderHumanActions: function () { renderHumanActions(); },
    renderClaimActions: function () { renderClaimActions(); },
    resolveClaims: function (from, tile) { resolveClaims(from, tile); },
    doDiscard: function (idx, tile) { doDiscard(idx, tile); },
    doKong: function (idx, tile, kind, from) { doKong(idx, tile, kind, from); },
    checkBaoExhaust: function () { checkBaoExhaust(); },
    rollBao: function (force) { rollBao(force); },
    exposedBao: function () { return baoExposedCount(); },
    remainingBao: function () { return baoRemaining(); },
    newGame: function () { newGame(); },
    nextRound: function () { startNextRound(); },
    undo: function () { return undo(); },
    undoCount: function () { return undoStack.length; },
    cheatMode: function () { return cheatMode; },
    match: function () { return MATCH; },
    win: function (idx, type, tile, from) { winGame(idx, type, tile, from); },
    settle: function (idx, type, from) { return settleList(idx, type, from); },
    act: function (d) { humanAction(d); },
    flush: function () {
      SND.flush(); // 先让等待音效的游戏回调入队
      var guard = 0;
      while (timer && guard++ < 10000) { var f = timer; timer = null; f(); }
    },
    sound: SND
  };
  // 高度兜底：旧版 WebView 不支持 dvh/vh 时，用 JS 精确铺满可视区（兼容平板横竖屏）
  function fitScreen() {
    var app = $('app');
    if (!app || !app.style) return;
    app.style.height = window.innerHeight + 'px';
  }
  window.addEventListener('resize', function () { applyLayout(); });
  window.addEventListener('orientationchange', function () { setTimeout(applyLayout, 250); });
  applyLayout();

  $('btnNew').onclick = startNextRound;
  $('btnSound').onclick = function () {
    var on = !SND.isEnabled();
    SND.setEnabled(on);
    this.textContent = on ? '🔊 音效' : '🔇 静音';
    this.classList.toggle('muted', !on);
    log(on ? '音效已开启：打牌报牌名、吃、碰、听、胡均有本地语音' : '音效已关闭（游戏照常进行，不再等待声音）');
  };
  // —— 背景音乐（独立于音效开关）——
  var BGM = window.MJBgm;
  function renderBgmList() {
    var box = $('bgmList');
    if (!box || !BGM) return;
    box.innerHTML = '';
    var playing = BGM.isOn();
    BGM.tracks.forEach(function (t) {
      var sel = playing && BGM.current() === t.id;
      var d = document.createElement('div');
      d.className = 'bgm-item' + (sel ? ' sel' : '');
      d.innerHTML = '<div><div class="nm">' + t.name + '</div><div class="sub">' + (t.desc || '本地游戏音乐 · 循环') + '</div></div><div class="tag">' + (sel ? '✓ 播放中' : '▶ 播放') + '</div>';
      d.onclick = function () {
        if (BGM.isOn() && BGM.current() === t.id) BGM.stop();
        else BGM.play(t.id);
        renderBgmList();
        syncBgmBtn();
      };
      box.appendChild(d);
    });
    var rnd = document.createElement('div');
    rnd.className = 'bgm-item';
    rnd.innerHTML = '<div><div class="nm">🎲 随机一首</div><div class="sub">从 4 首里随机挑一首播放</div></div><div class="tag">▶ 播放</div>';
    rnd.onclick = function () { BGM.playRandom(); renderBgmList(); syncBgmBtn(); };
    box.appendChild(rnd);
    var off = document.createElement('div');
    off.className = 'bgm-item';
    off.innerHTML = '<div><div class="nm">✕ 关闭音乐</div><div class="sub">不播放背景音乐</div></div><div class="tag">' + (BGM.isOn() ? '' : '✓') + '</div>';
    off.onclick = function () { BGM.stop(); renderBgmList(); syncBgmBtn(); };
    box.appendChild(off);
  }
  function syncBgmBtn() {
    if (!BGM) return;
    var b = $('btnBgm');
    b.classList.toggle('on', BGM.isOn());
    b.textContent = BGM.isOn() ? '🎵 音乐♪' : '🎵 音乐';
  }
  $('btnBgm').onclick = function () {
    renderBgmList();
    $('bgmVolume').value = BGM ? BGM.getVolume() : 0.32;
    $('bgmModal').classList.add('show');
  };
  $('btnBgmClose').onclick = function () { $('bgmModal').classList.remove('show'); };
  $('bgmModal').onclick = function (e) { if (e.target === $('bgmModal')) $('bgmModal').classList.remove('show'); };
  $('bgmVolume').oninput = function () { if (BGM) BGM.setVolume(this.value); };
  // 自动播放（含被拦截后借首次手势补播）开始后，刷新按钮状态
  window.addEventListener('mjbgmchanged', function () {
    syncBgmBtn();
    var m = $('bgmModal');
    if (m && m.classList.contains('show')) renderBgmList();
  });
  syncBgmBtn();

  // v2.8.0：设置菜单里的「作弊模式」也作为父菜单入口，展开「明牌 / 回退」子按钮
  $('btnCheat').onclick = function () { toggleCheatMenu(this); };
  // —— 关于弹窗四标签页 ——
  function setAboutTab(tab) {
    var tabs = document.querySelectorAll('#aboutModal .about-tab');
    var panes = document.querySelectorAll('#aboutModal .about-pane');
    var i;
    for (i = 0; i < tabs.length; i++) tabs[i].classList.toggle('active', tabs[i].getAttribute('data-tab') === tab);
    for (i = 0; i < panes.length; i++) panes[i].classList.toggle('active', panes[i].getAttribute('data-pane') === tab);
    var card = document.querySelector('#aboutModal .card');
    if (card) card.scrollTop = 0;
  }
  function openAbout(tab) {
    setAboutTab(tab || 'author');
    $('aboutModal').classList.add('show');
  }
  (function bindAboutTabs() {
    var tabs = document.querySelectorAll('#aboutModal .about-tab');
    for (var i = 0; i < tabs.length; i++) {
      (function (t) {
        t.onclick = function () { setAboutTab(t.getAttribute('data-tab')); };
      })(tabs[i]);
    }
  })();
  // —— 设置菜单：由底部操作栏「⚙ 设置」按钮唤出 ——
  var settingsMenuEl = $('settingsMenu');
  var cheatMenuEl = $('cheatMenu');
  function closeSettings() {
    if (settingsMenuEl) settingsMenuEl.classList.remove('open');
  }
  // v2.8.0 作弊模式子菜单状态 / 按钮文案
  function cheatMenuOpen() {
    return !!(cheatMenuEl && cheatMenuEl.classList.contains('open'));
  }
  function syncCheatMenuUI() {
    var rev = $('btnReveal'), un = $('btnUndo');
    if (rev) {
      rev.classList.toggle('active', cheatMode);
      rev.textContent = cheatMode ? '明牌中' : '明牌';
    }
    if (un) {
      un.textContent = '↶ 回退 (' + undoStack.length + ')';
      un.disabled = undoStack.length === 0;
    }
    var open = cheatMenuOpen();
    var sb = $('btnCheat');
    if (sb) {
      sb.classList.toggle('active', cheatMode || open);
      sb.textContent = cheatMode ? '明牌中' : '作弊模式';
    }
    var barBtn = document.querySelector('#actionbar button[data-act="cheat"]');
    if (barBtn) {
      barBtn.classList.toggle('primary', cheatMode || open);
      barBtn.classList.toggle('ghost', !(cheatMode || open));
    }
  }
  // 把弹层定位到触发按钮上方（放不下则下方），兼容安卓9 绝对坐标
  function positionPopup(menu, anchor) {
    if (!menu || !anchor) return;
    var r = anchor.getBoundingClientRect();
    var mh = menu.offsetHeight || 110;
    var mw = menu.offsetWidth || 150;
    var left = Math.max(6, Math.min(r.left + r.width / 2 - mw / 2, window.innerWidth - mw - 6));
    var top = r.top - mh - 8;
    if (top < 6) top = Math.min(r.bottom + 8, window.innerHeight - mh - 6);
    menu.style.left = left + 'px';
    menu.style.top = Math.max(6, top) + 'px';
    menu.style.bottom = 'auto';
  }
  function toggleCheatMenu(anchor) {
    if (!cheatMenuEl) return;
    var willOpen = !cheatMenuEl.classList.contains('open');
    if (willOpen) {
      closeSettings(); // 父菜单与设置菜单互斥，避免叠在一起
      syncCheatMenuUI();
      cheatMenuEl.classList.add('open');
      positionPopup(cheatMenuEl, anchor || $('btnCheat'));
    } else {
      cheatMenuEl.classList.remove('open');
    }
    syncCheatMenuUI();
  }
  function closeCheatMenu() {
    if (cheatMenuEl) cheatMenuEl.classList.remove('open');
    syncCheatMenuUI();
  }
  (function bindCheatMenu() {
    var menu = cheatMenuEl;
    if (!menu) return;
    $('btnReveal').onclick = function () { humanAction({ act: 'reveal' }); };
    $('btnUndo').onclick = function () { humanAction({ act: 'undo' }); };
    document.addEventListener('click', function (e) {
      if (!menu.classList.contains('open')) return;
      var t = e.target;
      if (menu.contains(t)) return;
      if (t && (t.id === 'btnCheat' || (t.getAttribute && t.getAttribute('data-act') === 'cheat'))) return;
      closeCheatMenu();
    });
  })();
  // 把菜单定位到底部「设置」按钮上方，兼容横竖屏；老 WebView 用绝对坐标而非 inset
  function positionSettings() {
    if (!settingsMenuEl) return;
    var btn = document.querySelector('#actionbar button[data-act="settings"]');
    if (!btn) return;
    var r = btn.getBoundingClientRect();
    var mh = settingsMenuEl.offsetHeight || 240;
    var mw = settingsMenuEl.offsetWidth || 150;
    var left = Math.max(6, Math.min(r.left + r.width / 2 - mw / 2, window.innerWidth - mw - 6));
    var top = r.top - mh - 8;
    if (top < 6) top = Math.min(r.bottom + 8, window.innerHeight - mh - 6);
    settingsMenuEl.style.left = left + 'px';
    settingsMenuEl.style.top = Math.max(6, top) + 'px';
    settingsMenuEl.style.bottom = 'auto';
  }
  function toggleSettings() {
    if (!settingsMenuEl) return;
    var willOpen = !settingsMenuEl.classList.contains('open');
    if (willOpen) {
      closeCheatMenu(); // 打开设置时收起作弊模式子菜单
      positionSettings();
    }
    settingsMenuEl.classList.toggle('open', willOpen);
  }
  (function bindSettings() {
    var menu = settingsMenuEl;
    if (!menu) return;
    // 点菜单内任意项后自动收起（音效/作弊等状态按钮也收起，保持界面精简）
    menu.addEventListener('click', function (e) {
      if (e.target && e.target.tagName === 'BUTTON') setTimeout(closeSettings, 60);
    });
    document.addEventListener('click', function (e) {
      if (!menu.contains(e.target) && !(e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'settings')) {
        closeSettings();
      }
    });
  })();

  $('btnRules').onclick = function () { openAbout('rules'); };
  $('btnAbout').onclick = function () { openAbout(); };
  // 「知道了」：关闭关于弹窗并收起设置菜单，直接回到主屏幕（两个标签页各有一个按钮）
  function closeAbout() {
    $('aboutModal').classList.remove('show');
    closeSettings();
  }
  var closeAboutBtns = document.querySelectorAll('#aboutModal .btnCloseAbout');
  for (var ci = 0; ci < closeAboutBtns.length; ci++) closeAboutBtns[ci].onclick = closeAbout;
  $('aboutModal').onclick = function (e) {
    if (e.target === $('aboutModal')) closeAbout();
  };
  $('btnLayout').onclick = function () { toggleLayout(); };
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }
  newGame();
})();
