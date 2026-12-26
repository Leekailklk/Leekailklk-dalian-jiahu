/* 大连麻将（夹胡）练习游戏 - 纯规则逻辑，可在浏览器与 Node 中共用 */
(function (global) {
  'use strict';

  var SUITS = { m: '万', s: '条', p: '饼' };
  var HONORS = ['东', '南', '西', '北', '中', '发', '白'];
  var SUIT_ORDER = { m: 0, s: 1, p: 2, z: 3 };
  var ALL_TYPES = [];
  var n, s, k;
  for (k = 0; k < 3; k++) {
    s = ['m', 's', 'p'][k];
    for (n = 1; n <= 9; n++) ALL_TYPES.push(n + s);
  }
  for (n = 1; n <= 7; n++) ALL_TYPES.push(n + 'z');
  var ZHONGBAI = { '5z': true, '6z': true, '7z': true };
  /* 大连规则：2、8 的数牌（2万/2条/2饼、8万/8条/8饼）不能做将牌；字牌不受限 */
  function isForbiddenPair(t) {
    return t[1] !== 'z' && (t[0] === '2' || t[0] === '8');
  }

  function sortKey(t) { return SUIT_ORDER[t[1]] * 10 + parseInt(t[0], 10); }
  function sortTiles(arr) { return arr.slice().sort(function (a, b) { return sortKey(a) - sortKey(b); }); }
  function tileText(t) {
    if (t[1] === 'z') return HONORS[parseInt(t[0], 10) - 1];
    return t[0] + SUITS[t[1]];
  }
  function buildWall() {
    var w = [];
    for (var idx = 0; idx < ALL_TYPES.length; idx++) {
      for (var c = 0; c < 4; c++) w.push(ALL_TYPES[idx]);
    }
    return w;
  }
  function shuffle(arr, rnd) {
    var a = arr.slice(), r = rnd || Math.random, j, tmp;
    for (var idx = a.length - 1; idx > 0; idx--) {
      j = Math.floor(r() * (idx + 1));
      tmp = a[idx]; a[idx] = a[j]; a[j] = tmp;
    }
    return a;
  }
  function counts(arr) {
    var c = {};
    for (var idx = 0; idx < arr.length; idx++) c[arr[idx]] = (c[arr[idx]] || 0) + 1;
    return c;
  }
  function unique(arr) { return Array.from(new Set(arr)); }

  /* 暗杠识别：暗杠不算开门。
     app.js 建暗杠副露时会带 concealed:true；老数据/测试里用 from === 自己座位号 表示。 */
  function isConcealedKong(m, idx) {
    if (!m || m.type !== 'kong') return false;
    if (m.concealed === true) return true;
    return idx !== undefined && idx !== null && m.from === idx;
  }
  /* 是否开门：有吃 / 碰 / 明杠 / 补杠即开门；只有暗杠仍算门清 */
  function hasOpenMeld(melds, idx) {
    return (melds || []).some(function (m) { return !isConcealedKong(m, idx); });
  }

  /* 把牌计数拆成 groupCount 个面子（顺子或刻子），返回所有可能组合 */
  function findDecompositions(c, groupCount) {
    var results = [];
    var keys = Object.keys(c).filter(function (t) { return c[t] > 0; })
      .sort(function (a, b) { return sortKey(a) - sortKey(b); });
    if (keys.length === 0) { if (groupCount === 0) results.push([]); return results; }
    if (groupCount <= 0) return results;
    var first = keys[0];

    /* 刻子：中、发、白可以成刻（v2.7.0 起放开）；v2.8.0 仅禁止「碰」，
       即别人打出时不能碰，手里自带的三张仍可成刻/暗刻 */
    if (c[first] >= 3) {
      c[first] -= 3;
      var pongs = findDecompositions(c, groupCount - 1);
      for (var p = 0; p < pongs.length; p++) {
        results.push([{ type: 'pong', tiles: [first, first, first] }].concat(pongs[p]));
      }
      c[first] += 3;
    }

    /* 顺子：仅数牌，且 first 必须是顺子最小的牌 */
    if (first[1] !== 'z') {
      var num = parseInt(first[0], 10), suit = first[1];
      if (num <= 7) {
        var a = num + suit, b = (num + 1) + suit, d = (num + 2) + suit;
        if (c[a] > 0 && c[b] > 0 && c[d] > 0) {
          c[a]--; c[b]--; c[d]--;
          var chows = findDecompositions(c, groupCount - 1);
          for (var q = 0; q < chows.length; q++) {
            results.push([{ type: 'chow', tiles: [a, b, d] }].concat(chows[q]));
          }
          c[a]++; c[b]++; c[d]++;
        }
      }
    }
    return results;
  }

  /* 胡牌张 winTile 是否以「夹胡」方式完成某个顺子：
     - 坎张：胡顺子的中间张（如 5、7 胡 6；1、3 胡 2）
     - 边张：1、2 胡 3（顺子最小为 1）；8、9 胡 7（顺子最大为 9）
     两面张（如 5、6 胡 4 或 7；2、3 胡 1 或 4）不算夹胡，一律拒绝。 */
  function isJiaChow(g, winTile) {
    if (!g || g.type !== 'chow' || !winTile || winTile[1] === 'z') return false;
    var t = g.tiles;
    if (t.length !== 3 || t[0][1] !== t[1][1] || t[1][1] !== t[2][1]) return false;
    var n0 = parseInt(t[0], 10), n1 = parseInt(t[1], 10), n2 = parseInt(t[2], 10);
    if (n1 !== n0 + 1 || n2 !== n0 + 2) return false; // 顺子须连续
    if (winTile[1] !== t[0][1]) return false;
    var w = parseInt(winTile, 10);
    if (w === n1) return true;       // 坎张：夹中间张
    if (w === n0) return n2 === 9;   // 边张：7-8-9 胡 7
    if (w === n2) return n0 === 1;   // 边张：1-2-3 胡 3
    return false;                    // 其余为两面张 → 拒绝
  }

  /* 大连夹胡胜利判定：
     hand 含最后一张进张，melds 为已亮出的面子。
     必须同时满足：开门（吃/碰/明杠/补杠，暗杠不算开门）、三色全、幺九或字牌、
     有顺子、有刻子（中发白做将可免）、
     赢张必须以坎张/边张（单张听）完成暗手里的一个顺子，排除两面张、单钓与手把一。 */
  function validWin(hand, melds, winTile, idx) {
    melds = melds || [];
    var c = counts(hand);
    var need = 4 - melds.length;
    // 最多 3 组吃碰杠：若达到 4 组，暗手只剩 1 张，摸一张成对即“手把一”，一律禁止
    if (need <= 0 || hand.length !== 14 - 3 * melds.length) return false;

    var allTiles = hand.concat.apply(hand, melds.map(function (m) { return m.tiles; }));
    var suitsPresent = {};
    allTiles.forEach(function (t) { if (t[1] !== 'z') suitsPresent[t[1]] = true; });
    if (!suitsPresent.m || !suitsPresent.s || !suitsPresent.p) return false;
    var hasYaojiu = allTiles.some(function (t) {
      return t[1] !== 'z' && (t[0] === '1' || t[0] === '9');
    });
    var hasHonor = allTiles.some(function (t) { return t[1] === 'z'; });
    if (!hasYaojiu && !hasHonor) return false;
    if (!hasOpenMeld(melds, idx)) return false; // 不许门清；暗杠不算开门

    var fixed = melds.map(function (m) {
      return {
        type: (m.type === 'pong' || m.type === 'kong') ? 'pong' : 'chow',
        tiles: m.tiles.slice(0, 3)
      };
    });
    var fixedPong = fixed.some(function (g) { return g.type === 'pong'; });
    var fixedChow = fixed.some(function (g) { return g.type === 'chow'; });

    /* 将牌不能是 2 或 8 的数牌（字牌含中发白不受限） */
    var pairKeys = Object.keys(c).filter(function (t) { return c[t] >= 2 && !isForbiddenPair(t); });
    for (var pi = 0; pi < pairKeys.length; pi++) {
      var pair = pairKeys[pi];
      c[pair] -= 2;
      var groups = findDecompositions(c, need);
      c[pair] += 2;
      for (var gi = 0; gi < groups.length; gi++) {
        var gs = groups[gi];
        var hasPong = fixedPong || gs.some(function (g) { return g.type === 'pong'; });
        var hasChow = fixedChow || gs.some(function (g) { return g.type === 'chow'; });
        if (!hasChow) continue;
        if (!hasPong && !ZHONGBAI[pair]) continue;
        var inJiaChow = gs.some(function (g) { return isJiaChow(g, winTile); });
        if (!inJiaChow) continue;
        return true;
      }
    }
    return false;
  }

  /* 返回 13 张暗手的所有可胡牌张（单张听判定用） */
  function getWaits(hand, melds, idx) {
    var c = counts(hand), out = [];
    for (var k = 0; k < ALL_TYPES.length; k++) {
      var t = ALL_TYPES[k];
      if ((c[t] || 0) >= 4) continue;
      if (validWin(hand.concat([t]), melds, t, idx)) out.push(t);
    }
    return out;
  }

  /* 吃牌组合（仅下家可用，字牌不可吃） */
  function chowOptions(hand, tile, melds) {
    if (tile[1] === 'z') return [];
    if (melds && melds.length >= 3) return []; // 禁止第 4 组副露，避免只剩一张牌
    var c = counts(hand), num = parseInt(tile[0], 10), suit = tile[1], opts = [];
    var starts = [num - 2, num - 1, num];
    for (var i = 0; i < starts.length; i++) {
      var st = starts[i];
      if (st < 1 || st > 7) continue;
      var a = st + suit, b = (st + 1) + suit, d = (st + 2) + suit;
      var need = [a, b, d].filter(function (x) { return x !== tile; });
      if (need.length === 2 && c[need[0]] > 0 && c[need[1]] > 0) {
        opts.push([a, b, d].sort(function (x, y) { return sortKey(x) - sortKey(y); }));
      }
    }
    return opts;
  }

  function canPong(hand, tile, melds) {
    // v2.8.0：中、发、白不能碰（仍可做将、成刻、明杠/暗杠）
    if (ZHONGBAI[tile]) return false;
    return (counts(hand)[tile] || 0) >= 2 && (!melds || melds.length < 3);
  }

  /* 杠的分工（v2.7.0 起中、发、白可成刻/杠；v2.8.0 仅禁止碰，中发白仍可明杠/暗杠）：
     暗杠 concealed：自己摸牌后手里有 4 张相同
     补杠 added：自己已碰出 3 张，手里又摸到同款第 4 张，把碰升级成杠
     明杠 open：别人打出一张，自己手里有 3 张相同，直接杠 */
  function concealedKongOptions(hand, melds) {
    if (!melds || melds.length >= 3) return [];
    var c = counts(hand), out = [];
    Object.keys(c).forEach(function (t) { if (c[t] >= 4) out.push(t); });
    return out;
  }
  function addedKongOptions(hand, melds) {
    // 补杠只是把已有碰升级成杠，不增加副露组数，3 组时仍允许
    if (!melds || melds.length >= 4) return [];
    var c = counts(hand), out = [];
    melds.forEach(function (m) {
      if (m.type === 'pong' && (c[m.tiles[0]] || 0) >= 1 && out.indexOf(m.tiles[0]) < 0) {
        out.push(m.tiles[0]);
      }
    });
    return out;
  }
  function canOpenKong(hand, tile, melds) {
    return (counts(hand)[tile] || 0) >= 3 && (!melds || melds.length < 3);
  }

  /* AI 出牌：优先打出能立刻听夹张的牌；否则按搭子价值评分打低分牌 */
  function aiDiscard(hand, melds, idx) {
    var uniq = unique(hand);
    if (hasOpenMeld(melds, idx)) {
      for (var i = 0; i < uniq.length; i++) {
        var t = uniq[i], ix = hand.indexOf(t);
        var rest = hand.slice(); rest.splice(ix, 1);
        var w = getWaits(rest, melds, idx);
        if (w.length === 1) return { tile: t, ready: true, wait: w[0] };
      }
    }
    var c = counts(hand), best = null, bestScore = Infinity;
    for (var j = 0; j < uniq.length; j++) {
      var tile = uniq[j], suit = tile[1], num = parseInt(tile[0], 10), score = 0;
      if (suit === 'z') {
        // 中发白可成刻/杠，但不能碰；仍按刻子/将牌价值留牌，不额外惩罚
        score = (c[tile] || 0) * 4;
      } else {
        score = (c[tile] || 0) * 3;
        if (num > 1 && c[(num - 1) + suit]) score += 2;
        if (num < 9 && c[(num + 1) + suit]) score += 2;
        if (num > 2 && c[(num - 2) + suit]) score += 1;
        if (num < 8 && c[(num + 2) + suit]) score += 1;
        if (num === 1 || num === 9) score -= 1;
        if (num >= 3 && num <= 7) score += 1;
      }
      score += Math.random() * 0.4;
      if (score < bestScore) { bestScore = score; best = tile; }
    }
    return { tile: best, ready: false, wait: null };
  }

  function calcWin(type, base) {
    base = base || 1;
    var fan = 1;
    if (['jian', 'dianpao', 'zimo', 'chongbao', 'mobao'].indexOf(type) >= 0) fan += 1; // 夹胡基础 +1
    if (type === 'chongbao') fan += 2;
    if (type === 'mobao') fan += 1;
    if (type === 'zimo') fan += 1;
    return { fan: fan, unit: Math.pow(2, fan - 1) * base };
  }

  var API = {
    SUITS: SUITS, HONORS: HONORS, ALL_TYPES: ALL_TYPES, ZHONGBAI: ZHONGBAI,
    sortKey: sortKey, sortTiles: sortTiles, tileText: tileText, buildWall: buildWall,
    shuffle: shuffle, counts: counts, unique: unique,
    isConcealedKong: isConcealedKong, hasOpenMeld: hasOpenMeld,
    findDecompositions: findDecompositions, validWin: validWin, getWaits: getWaits,
    chowOptions: chowOptions, canPong: canPong,
    concealedKongOptions: concealedKongOptions, addedKongOptions: addedKongOptions,
    canOpenKong: canOpenKong,
    aiDiscard: aiDiscard, calcWin: calcWin
  };
  global.MJLogic = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
