/* افحص أرضي — a small GeoTIFF reader for the browser (no outside library).
   Reads only the part of the file a window needs, so a full Landsat or Sentinel band stays light.
   Supports: classic TIFF (II/MM), strips and tiles, chunky and planar bands, 8/16/32-bit integers and 32/64-bit floats,
   no compression, LZW, Deflate and PackBits, predictors 2 and 3, and the GeoTIFF georeferencing tags. */
(function () {
  'use strict';
  var TIFF = window.TIFF = {};

  /* a source is anything with read(offset, length) → Promise<ArrayBuffer> */
  TIFF.fileSource = function (blob) { return { size: blob.size, name: blob.name || '', read: function (o, n) { return blob.slice(o, o + n).arrayBuffer(); } }; };
  TIFF.bufferSource = function (buf) { return { size: buf.byteLength, name: '', read: function (o, n) { return Promise.resolve(buf.slice(o, o + n)); } }; };

  var TYPESZ = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 16: 8 };
  TIFF.open = function (src) {
    return src.read(0, Math.min(src.size, 65536)).then(function (head) {
      var dv = new DataView(head), bo = dv.getUint16(0);
      if (bo !== 0x4949 && bo !== 0x4D4D) throw new Error('not a TIFF');
      var le = bo === 0x4949, magic = dv.getUint16(2, le);
      if (magic === 43) throw new Error('BigTIFF');
      if (magic !== 42) throw new Error('not a TIFF');
      var cache = { off: 0, buf: head };
      function bytes(o, n) { if (o >= cache.off && o + n <= cache.off + cache.buf.byteLength) return Promise.resolve(new DataView(cache.buf, o - cache.off, n)); return src.read(o, n).then(function (b) { return new DataView(b); }); }
      function readIFD(off) {
        return bytes(off, 2).then(function (d0) {
          var n = d0.getUint16(0, le);
          return bytes(off, 2 + n * 12 + 4).then(function (d) {
            var tags = {}, pend = [];
            for (var i = 0; i < n; i++) {
              var p = 2 + i * 12, tag = d.getUint16(p, le), ty = d.getUint16(p + 2, le), cnt = d.getUint32(p + 4, le), sz = (TYPESZ[ty] || 1) * cnt;
              (function (tag, ty, cnt, sz, p) {
                var get = sz <= 4 ? Promise.resolve(new DataView(d.buffer, d.byteOffset + p + 8, 4)) : bytes(d.getUint32(p + 8, le), sz);
                pend.push(get.then(function (v) { tags[tag] = vals(v, ty, cnt, le); }));
              })(tag, ty, cnt, sz, p);
            }
            var next = d.getUint32(2 + n * 12, le);
            return Promise.all(pend).then(function () { return { tags: tags, next: next }; });
          });
        });
      }
      return readIFD(dv.getUint32(4, le)).then(function (r) { return build(src, r.tags, le); });
    });
  };
  function vals(v, ty, cnt, le) {
    var out = [], i;
    if (ty === 2) { var s = ''; for (i = 0; i < cnt; i++) { var c = v.getUint8(i); if (c) s += String.fromCharCode(c); } try { s = decodeURIComponent(escape(s)); } catch (e) {} return s; }
    for (i = 0; i < cnt; i++) {
      switch (ty) {
        case 1: case 7: out.push(v.getUint8(i)); break; case 6: out.push(v.getInt8(i)); break;
        case 3: out.push(v.getUint16(i * 2, le)); break; case 8: out.push(v.getInt16(i * 2, le)); break;
        case 4: out.push(v.getUint32(i * 4, le)); break; case 9: out.push(v.getInt32(i * 4, le)); break;
        case 5: out.push(v.getUint32(i * 8, le) / v.getUint32(i * 8 + 4, le)); break; case 10: out.push(v.getInt32(i * 8, le) / v.getInt32(i * 8 + 4, le)); break;
        case 11: out.push(v.getFloat32(i * 4, le)); break; case 12: out.push(v.getFloat64(i * 8, le)); break;
        case 16: out.push(Number(v.getBigUint64(i * 8, le))); break;
        default: out.push(0);
      }
    }
    return out;
  }
  function one(x, d) { return x == null ? d : (Array.isArray(x) ? x[0] : x); }

  function build(src, T, le) {
    var W = one(T[256]), H = one(T[257]), spp = one(T[277], 1), bps = T[258] || [1], fmt = one(T[339], 1), comp = one(T[259], 1), pred = one(T[317], 1), planar = one(T[284], 1);
    var tiled = !!T[322], tw = tiled ? one(T[322]) : W, th = tiled ? one(T[323]) : one(T[278], H), offs = tiled ? T[324] : T[273], cnts = tiled ? T[325] : T[279];
    var bits = bps[0], img = { width: W, height: H, bands: spp, bits: bits, format: fmt === 3 ? 'float' : fmt === 2 ? 'int' : 'uint', compression: comp, photometric: one(T[262], 1), tiled: tiled, name: src.name, size: src.size, le: le };
    img.typeName = (img.format === 'float' ? 'Float' : img.format === 'int' ? 'Int' : 'UInt') + bits;
    if (T[42113] != null) { var nd = parseFloat(String(T[42113]).trim()); if (!isNaN(nd)) img.nodata = nd; }
    if (T[42112]) img.gdalMeta = String(T[42112]);
    if (T[270]) img.description = String(T[270]);
    if (T[306]) img.datetime = String(T[306]);
    if (T[305]) img.software = String(T[305]);
    img.palette = !!T[320];
    /* georeferencing */
    var geo = { ok: false };
    if (T[34264] && T[34264].length >= 16) { var M = T[34264]; geo = { ok: true, a: M[0], b: M[1], c: M[3], d: M[4], e: M[5], f: M[7] }; }
    else if (T[33550] && T[33922]) { var S = T[33550], P = T[33922]; geo = { ok: true, a: S[0], b: 0, c: P[3] - P[0] * S[0], d: 0, e: -S[1], f: P[4] + P[1] * S[1] }; }
    if (T[34735]) {
      var K = T[34735], keys = {}; for (var i = 4; i + 3 < K.length; i += 4) { var id = K[i], loc = K[i + 1], cnt = K[i + 2], vo = K[i + 3]; keys[id] = loc === 0 ? vo : loc === 34736 && T[34736] ? T[34736].slice(vo, vo + cnt) : loc === 34737 && T[34737] ? String(T[34737]).substr(vo, cnt) : null; }
      geo.model = keys[1024]; geo.raster = keys[1025]; geo.epsg = keys[3072] && keys[3072] !== 32767 ? keys[3072] : (keys[1024] === 2 && keys[2048] && keys[2048] !== 32767 ? keys[2048] : null);
      geo.citation = keys[1026] || keys[3073] || keys[2049] || '';
      if (!geo.epsg && keys[1024] === 2) geo.epsg = 4326;
      if (geo.ok && keys[1025] === 2) { geo.c -= geo.a / 2; geo.f -= geo.e / 2; } /* PixelIsPoint → corner */
    }
    img.geo = geo;
    var bpp = bits / 8, chunkRows = th, across = Math.ceil(W / tw), down = Math.ceil(H / th);
    var cacheC = {};
    function chunk(ix, iy, band) {
      var k = planar === 2 ? band * across * down + iy * across + ix : iy * across + ix;
      if (cacheC[k]) return cacheC[k];
      var o = offs[k], n = cnts[k];
      return (cacheC[k] = src.read(o, n).then(function (buf) { return decode(buf, comp); }).then(function (raw) {
        var nb = planar === 2 ? 1 : spp, cw = tw, ch = tiled ? th : Math.min(th, H - iy * th), need = cw * ch * nb * bpp, u8 = new Uint8Array(raw.byteLength >= need ? raw : padTo(raw, need));
        if (!le && bpp > 1) for (var q = 0; q + bpp <= u8.length; q += bpp) Array.prototype.reverse.call(u8.subarray(q, q + bpp));
        if (pred === 2) unpred2(u8, cw, ch, nb, bits, img.format);
        if (pred === 3) u8 = unpred3(u8, cw, ch, nb, bpp);
        return typed(u8.buffer.slice(u8.byteOffset, u8.byteOffset + need), img.format, bits);
      }));
    }
    /* read a window [x0,y0,x1,y1) of one band (0-based) → Float32Array (w*h) */
    img.readWindow = function (band, x0, y0, x1, y1, step) {
      step = step || 1; x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
      var w = Math.max(0, Math.ceil((x1 - x0) / step)), h = Math.max(0, Math.ceil((y1 - y0) / step)), out = new Float32Array(w * h).fill(NaN);
      if (!w || !h) return Promise.resolve({ data: out, w: w, h: h, x0: x0, y0: y0, step: step });
      var jobs = [], nb = planar === 2 ? 1 : spp, bi = planar === 2 ? 0 : band;
      for (var cy = Math.floor(y0 / th); cy <= Math.floor((y1 - 1) / th); cy++) for (var cx = Math.floor(x0 / tw); cx <= Math.floor((x1 - 1) / tw); cx++) (function (cx, cy) {
        jobs.push(chunk(cx, cy, band).then(function (A) {
          for (var oy = 0; oy < h; oy++) { var y = y0 + oy * step; if (y < cy * th || y >= (cy + 1) * th) continue; var ry = y - cy * th;
            for (var ox = 0; ox < w; ox++) { var x = x0 + ox * step; if (x < cx * tw || x >= (cx + 1) * tw) continue; out[oy * w + ox] = A[(ry * tw + (x - cx * tw)) * nb + bi]; } }
        }));
      })(cx, cy);
      return Promise.all(jobs).then(function () { if (img.nodata != null) for (var i = 0; i < out.length; i++) if (out[i] === img.nodata) out[i] = NaN; return { data: out, w: w, h: h, x0: x0, y0: y0, step: step }; });
    };
    /* pixel ↔ map (in the file's own coordinate system) */
    img.toMap = function (px, py) { var g = img.geo; return [g.c + g.a * px + g.b * py, g.f + g.d * px + g.e * py]; };
    img.toPixel = function (X, Y) { var g = img.geo, det = g.a * g.e - g.b * g.d; return [(g.e * (X - g.c) - g.b * (Y - g.f)) / det, (-g.d * (X - g.c) + g.a * (Y - g.f)) / det]; };
    return img;
  }
  function padTo(b, n) { var u = new Uint8Array(n); u.set(new Uint8Array(b).subarray(0, n)); return u.buffer; }
  function typed(buf, fmt, bits) {
    if (fmt === 'float') return bits === 64 ? new Float64Array(buf) : new Float32Array(buf);
    if (fmt === 'int') return bits === 8 ? new Int8Array(buf) : bits === 16 ? new Int16Array(buf) : new Int32Array(buf);
    return bits === 8 ? new Uint8Array(buf) : bits === 16 ? new Uint16Array(buf) : bits === 32 ? new Uint32Array(buf) : new Uint8Array(buf);
  }
  function unpred2(u8, w, h, nb, bits, fmt) {
    var bpp = bits / 8, A = bits === 8 ? u8 : bits === 16 ? new Uint16Array(u8.buffer, u8.byteOffset, u8.length / 2) : new Uint32Array(u8.buffer, u8.byteOffset, u8.length / 4);
    for (var y = 0; y < h; y++) for (var x = 1; x < w; x++) for (var b = 0; b < nb; b++) { var i = (y * w + x) * nb + b; A[i] = A[i] + A[i - nb]; }
  }
  function unpred3(u8, w, h, nb, bpp) { /* floating-point predictor: byte differences then de-shuffle */
    var out = new Uint8Array(u8.length), row = w * nb * bpp;
    for (var y = 0; y < h; y++) {
      var r = u8.subarray(y * row, (y + 1) * row); for (var i = nb; i < row; i++) r[i] = (r[i] + r[i - nb]) & 255;
      var cnt = w * nb; for (var k = 0; k < cnt; k++) for (var bt = 0; bt < bpp; bt++) out[y * row + k * bpp + bt] = r[(bpp - 1 - bt) * cnt + k];
    }
    return out;
  }

  TIFF._unpred3 = unpred3; TIFF._lzw = function (u) { return lzw(u); };
  /* ------------------------------------------------------------ decompression */
  function decode(buf, comp) {
    if (comp === 1) return Promise.resolve(buf);
    if (comp === 5) return Promise.resolve(lzw(new Uint8Array(buf)));
    if (comp === 8 || comp === 32946) return inflate(buf);
    if (comp === 32773) return Promise.resolve(packbits(new Uint8Array(buf)));
    return Promise.reject(new Error('compression ' + comp));
  }
  function inflate(buf) {
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('Deflate'));
    var ds = new DecompressionStream('deflate'), w = ds.writable.getWriter(); w.write(new Uint8Array(buf)); w.close();
    return new Response(ds.readable).arrayBuffer().catch(function () { var d2 = new DecompressionStream('deflate-raw'), w2 = d2.writable.getWriter(); w2.write(new Uint8Array(buf, 2)); w2.close(); return new Response(d2.readable).arrayBuffer(); });
  }
  function lzw(inp) { /* TIFF LZW: MSB-first codes, 9–12 bits, early change */
    var out = new Uint8Array(Math.max(4096, inp.length * 4)), op = 0, dict = [], bitPos = 0, width = 9, prev = null, i;
    function grow(n) { if (op + n <= out.length) return; var o2 = new Uint8Array(Math.max(out.length * 2, op + n)); o2.set(out); out = o2; }
    function reset() { dict = []; for (i = 0; i < 256; i++) dict[i] = [i]; dict[256] = null; dict[257] = null; width = 9; }
    function read() { var v = 0; for (var k = 0; k < width; k++) { var byte = inp[(bitPos >> 3)]; if (byte === undefined) return 257; v = (v << 1) | ((byte >> (7 - (bitPos & 7))) & 1); bitPos++; } return v; }
    reset();
    for (;;) {
      var code = read(); if (code === 257) break;
      if (code === 256) { reset(); code = read(); if (code === 257) break; var e0 = dict[code]; grow(e0.length); out.set(e0, op); op += e0.length; prev = e0; continue; }
      var entry = code < dict.length && dict[code] ? dict[code] : prev.concat([prev[0]]);
      grow(entry.length); out.set(entry, op); op += entry.length;
      dict.push(prev.concat([entry[0]])); prev = entry;
      var n = dict.length; if (n >= 511 && width === 9) width = 10; else if (n >= 1023 && width === 10) width = 11; else if (n >= 2047 && width === 11) width = 12;
    }
    return out.slice(0, op).buffer;
  }
  function packbits(inp) { var out = [], i = 0; while (i < inp.length) { var n = (inp[i] << 24) >> 24; i++; if (n >= 0) { for (var k = 0; k <= n; k++) out.push(inp[i++]); } else if (n !== -128) { var v = inp[i++]; for (var k2 = 0; k2 < 1 - n; k2++) out.push(v); } } return new Uint8Array(out).buffer; }

  /* ------------------------------------------------------------ coordinate systems the reader converts to WGS84 */
  TIFF.crsName = function (epsg) { if (!epsg) return ''; if (epsg === 4326) return 'WGS 84 (EPSG:4326)'; if (epsg === 3857) return 'Web Mercator (EPSG:3857)'; if (epsg > 32600 && epsg <= 32660) return 'WGS 84 / UTM ' + (epsg - 32600) + 'N (EPSG:' + epsg + ')'; if (epsg > 32700 && epsg <= 32760) return 'WGS 84 / UTM ' + (epsg - 32700) + 'S (EPSG:' + epsg + ')'; return 'EPSG:' + epsg; };
  TIFF.supported = function (epsg) { return epsg === 4326 || epsg === 3857 || (epsg > 32600 && epsg <= 32660) || (epsg > 32700 && epsg <= 32760); };
  TIFF.fromLatLon = function (epsg, lat, lon) {
    var FD = window.FIELD;
    if (epsg === 4326) return [lon, lat];
    if (epsg === 3857) return [lon * 20037508.34 / 180, Math.log(Math.tan((90 + lat) * Math.PI / 360)) * 6378137];
    if (epsg > 32600 && epsg <= 32660) { var u = FD.toUTM(lat, lon, epsg - 32600); return [u.e, u.n]; }
    if (epsg > 32700 && epsg <= 32760) { var v = FD.toUTM(lat, lon, epsg - 32700); return [v.e, v.n + (lat >= 0 ? 10000000 : 0)]; }
    throw new Error('EPSG:' + epsg);
  };
  TIFF.toLatLon = function (epsg, X, Y) {
    var FD = window.FIELD;
    if (epsg === 4326) return [Y, X];
    if (epsg === 3857) return [Math.atan(Math.sinh(Y / 6378137)) * 180 / Math.PI, X / 20037508.34 * 180];
    if (epsg > 32600 && epsg <= 32660) return FD.fromUTM(X, Y, epsg - 32600, false);
    if (epsg > 32700 && epsg <= 32760) return FD.fromUTM(X, Y, epsg - 32700, true);
    throw new Error('EPSG:' + epsg);
  };
  /* pixel size in metres */
  TIFF.pixelMetres = function (img) { var g = img.geo; if (!g.ok) return null; var px = Math.hypot(g.a, g.d), py = Math.hypot(g.b, g.e); if (g.epsg === 4326) { var c = img.toMap(img.width / 2, img.height / 2); return [px * 111320 * Math.cos(c[1] * Math.PI / 180), py * 110574]; } if (g.epsg === 3857) { var c2 = TIFF.toLatLon(3857, img.toMap(img.width / 2, img.height / 2)[0], img.toMap(img.width / 2, img.height / 2)[1]); var k = Math.cos(c2[0] * Math.PI / 180); return [px * k, py * k]; } return [px, py]; };
})();
