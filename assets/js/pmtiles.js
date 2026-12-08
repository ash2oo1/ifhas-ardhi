/* افحص أرضي — a small reader for PMTiles v3 archives of Mapbox Vector Tiles (used for the Overture places layer).
   Bytes are read through our own endpoint /api/ovt (range proxy), so the browser never needs the bucket's CORS. */
(function (w) {
  'use strict';
  var P = w.PMT = {};

  /* ---------------------------------------------------------------- varints and tile ids (PMTiles v3 spec) */
  function Reader(buf) { this.b = buf; this.p = 0; }
  Reader.prototype.varint = function () {
    var r = 0, s = 1, b;
    do { b = this.b[this.p++]; r += (b & 0x7f) * s; s *= 128; } while (b >= 0x80);
    return r;
  };
  var TZ = [0]; for (var z = 1; z <= 26; z++) TZ[z] = TZ[z - 1] + Math.pow(4, z - 1);
  function rotate(n, xy, rx, ry) { if (ry === 0) { if (rx === 1) { xy[0] = n - 1 - xy[0]; xy[1] = n - 1 - xy[1]; } var t = xy[0]; xy[0] = xy[1]; xy[1] = t; } }
  P.tileId = function (z, x, y) {
    var n = Math.pow(2, z), xy = [x, y], d = 0;
    for (var s = n / 2; s >= 1; s /= 2) { var rx = (xy[0] & s) > 0 ? 1 : 0, ry = (xy[1] & s) > 0 ? 1 : 0; d += s * s * ((3 * rx) ^ ry); rotate(s, xy, rx, ry); }
    return TZ[z] + d;
  };

  function u64(dv, o) { return dv.getUint32(o + 4, true) * 4294967296 + dv.getUint32(o, true); }
  function header(buf) {
    var dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    var magic = String.fromCharCode.apply(null, buf.slice(0, 7));
    if (magic !== 'PMTiles' || buf[7] !== 3) throw new Error('not a PMTiles v3 archive');
    return { rootOff: u64(dv, 8), rootLen: u64(dv, 16), leafOff: u64(dv, 40), dataOff: u64(dv, 56), icomp: buf[97], tcomp: buf[98], ttype: buf[99], minZ: buf[100], maxZ: buf[101] };
  }
  function decompress(buf, c) {
    if (c === 0 || c === 1) return Promise.resolve(buf);
    if (c !== 2) return Promise.reject(new Error('unsupported compression ' + c));
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('this browser cannot decompress'));
    var st = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(st).arrayBuffer().then(function (a) { return new Uint8Array(a); });
  }
  function directory(buf) {
    var r = new Reader(buf), n = r.varint(), E = [], i, last = 0;
    for (i = 0; i < n; i++) { last += r.varint(); E.push({ id: last, run: 0, len: 0, off: 0 }); }
    for (i = 0; i < n; i++) E[i].run = r.varint();
    for (i = 0; i < n; i++) E[i].len = r.varint();
    for (i = 0; i < n; i++) { var v = r.varint(); E[i].off = v === 0 && i > 0 ? E[i - 1].off + E[i - 1].len : v - 1; }
    return E;
  }
  function find(E, id) {
    var lo = 0, hi = E.length - 1;
    while (lo <= hi) { var mid = (lo + hi) >> 1, c = id - E[mid].id; if (c > 0) lo = mid + 1; else if (c < 0) hi = mid - 1; else return E[mid]; }
    if (hi >= 0) { var e = E[hi]; if (e.run === 0) return e; if (id - e.id < e.run) return e; }
    return null;
  }

  /* ---------------------------------------------------------------- an archive: fetch(range) → Uint8Array */
  P.open = function (fetchRange) {
    var A = { dirs: {} };
    A.ready = fetchRange(0, 16384).then(function (b) {
      A.h = header(b);
      var rootFrom = A.h.rootOff < b.length && A.h.rootOff + A.h.rootLen <= b.length ? Promise.resolve(b.slice(A.h.rootOff, A.h.rootOff + A.h.rootLen)) : fetchRange(A.h.rootOff, A.h.rootLen);
      return rootFrom.then(function (rb) { return decompress(rb, A.h.icomp); }).then(function (d) { A.root = directory(d); return A; });
    });
    function leaf(off, len) {
      var k = off + ':' + len;
      if (!A.dirs[k]) A.dirs[k] = fetchRange(A.h.leafOff + off, len).then(function (b) { return decompress(b, A.h.icomp); }).then(directory);
      return A.dirs[k];
    }
    A.tile = function (z, x, y) {
      var id = P.tileId(z, x, y);
      return A.ready.then(function () {
        var step = function (E, depth) {
          var e = find(E, id); if (!e) return null;
          if (e.run === 0) return depth > 3 ? null : leaf(e.off, e.len).then(function (L) { return step(L, depth + 1); });
          return fetchRange(A.h.dataOff + e.off, e.len).then(function (b) { return decompress(b, A.h.tcomp); });
        };
        return step(A.root, 0);
      });
    };
    return A;
  };

  /* ---------------------------------------------------------------- Mapbox Vector Tile (protobuf) → point features */
  function PB(buf) { this.b = buf; this.p = 0; this.e = buf.length; }
  PB.prototype.varint = Reader.prototype.varint;
  PB.prototype.skip = function (wt) { if (wt === 0) this.varint(); else if (wt === 1) this.p += 8; else if (wt === 2) { var l = this.varint(); this.p += l; } else if (wt === 5) this.p += 4; else throw new Error('bad wire type'); };
  PB.prototype.bytes = function () { var l = this.varint(), s = this.b.subarray(this.p, this.p + l); this.p += l; return s; };
  var TD = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;
  PB.prototype.str = function () { return TD.decode(this.bytes()); };
  function packed(pb) { var s = pb.bytes(), r = new Reader(s), out = []; while (r.p < s.length) out.push(r.varint()); return out; }
  function zz(n) { return (n >>> 1) ^ -(n & 1); }
  function value(buf) {
    var pb = new PB(buf), v = null;
    while (pb.p < pb.e) {
      var t = pb.varint(), f = t >> 3, wt = t & 7;
      if (f === 1) v = pb.str();
      else if (f === 2) { v = new DataView(buf.buffer, buf.byteOffset + pb.p, 4).getFloat32(0, true); pb.p += 4; }
      else if (f === 3) { v = new DataView(buf.buffer, buf.byteOffset + pb.p, 8).getFloat64(0, true); pb.p += 8; }
      else if (f === 4 || f === 5) v = pb.varint();
      else if (f === 6) v = zz(pb.varint());
      else if (f === 7) v = !!pb.varint();
      else pb.skip(wt);
    }
    return v;
  }
  P.decode = function (buf, z, x, y) {
    var pb = new PB(buf), out = [];
    while (pb.p < pb.e) {
      var t = pb.varint(); if ((t >> 3) !== 3 || (t & 7) !== 2) { pb.skip(t & 7); continue; }
      var lb = pb.bytes(), L = new PB(lb), name = '', keys = [], vals = [], feats = [], extent = 4096;
      while (L.p < L.e) {
        var lt = L.varint(), lf = lt >> 3;
        if (lf === 1) name = L.str(); else if (lf === 2) feats.push(L.bytes()); else if (lf === 3) keys.push(L.str()); else if (lf === 4) vals.push(value(L.bytes())); else if (lf === 5) extent = L.varint(); else L.skip(lt & 7);
      }
      var n = Math.pow(2, z);
      feats.forEach(function (fb) {
        var F = new PB(fb), tags = [], geom = [], type = 0, id = null;
        while (F.p < F.e) { var ft = F.varint(), ff = ft >> 3; if (ff === 1) id = F.varint(); else if (ff === 2) tags = packed(F); else if (ff === 3) type = F.varint(); else if (ff === 4) geom = packed(F); else F.skip(ft & 7); }
        var px = 0, py = 0, sx = 0, sy = 0, cnt = 0, i = 0;
        while (i < geom.length) { var cmd = geom[i] & 7, c = geom[i] >> 3; i++; if (cmd === 1 || cmd === 2) { for (var k = 0; k < c; k++) { px += zz(geom[i++]); py += zz(geom[i++]); sx += px; sy += py; cnt++; } } }
        if (!cnt) return;
        var gx = (x + sx / cnt / extent) / n, gy = (y + sy / cnt / extent) / n;
        var props = {}; for (var j = 0; j + 1 < tags.length; j += 2) props[keys[tags[j]]] = vals[tags[j + 1]];
        out.push({ layer: name, type: type, id: id, lon: gx * 360 - 180, lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * gy))) * 180 / Math.PI, props: props });
      });
    }
    return out;
  };
  P.tileXY = function (lat, lon, z) { var n = Math.pow(2, z), r = lat * Math.PI / 180; return [Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)]; };
})(window);
