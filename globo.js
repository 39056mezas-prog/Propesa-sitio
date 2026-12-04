// PROPESA · globo de la portada
// La imagen satelital (NASA Blue Marble) sobre una esfera en WebGL, sin librerías.
// Se gira arrastrando dentro de un límite (entre Asia y Baja California); al soltar sigue
// girando y frena. Encima, en un lienzo 2D: rutas en arcos, luces que viajan, puntos y nombres.
(function () {
  'use strict';
  // Letra del sistema (SF Pro en iPhone, iPad y Mac), igual que el resto del sitio.
  var LETRA = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", "Segoe UI", Roboto, Arial, sans-serif';
  var RAD = Math.PI / 180;
  // 8/nov/2026 (usuario: «quiero poder girar el globo»): de lado gira completo (360°); arriba y abajo con límite.
  // Si nadie lo toca unos segundos, regresa solo a Ensenada y Asia.
  var LIM = { lat: [-10, 55] };
  var dlonA = function (a, b) { return ((b - a + 540) % 360) - 180; };   // diferencia más corta entre dos longitudes
  var INICIO = { lon: 177, lat: 22 };
  var ENS = [-116.6, 31.87];
  var DEST = [
    { n: 'China continental', p: [110, 31.5], dx: 12, dy: -14, a: 'left' },
    { n: 'Taiwán', p: [120.97, 23.75], dx: 14, dy: 2, a: 'left' },
    { n: 'Hong Kong', p: [114.17, 22.3], dx: -6, dy: 22, a: 'center' }
  ];

  // Barcos de pesca (pedido del usuario, 3/dic/2026: «quiero barquitos de pesca en el mundo 3D»). Modelo 3D de un caique
  // (img/barco-pesca-1.bin, hecho de herramientas/caique-fishing-boat.glb con herramientas/hornear_barco.py). Van frente a la costa del Pacífico de
  // Baja California, donde pescan la langosta las cooperativas; cada uno da vueltas despacio y se mece.
  // p: centro [lon, lat]; r: radio de la vuelta en grados; per: segundos por vuelta; s: sentido; f: fase.
  var BARCOS = [
    { p: [-116.2, 28.7], r: .5, per: 90, s: 1, f: .1 },
    { p: [-113.9, 25.3], r: .55, per: 110, s: -1, f: .55, chico: false },   // en un globo chico (teléfono) no cabe
    { p: [-111.2, 21.9], r: .45, per: 80, s: 1, f: .8 }
  ];

  var quieto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function arco(a, b, n) {
    // puntos de gran círculo entre a y b ([lon, lat] en grados)
    var p1 = xyz(a[0], a[1]), p2 = xyz(b[0], b[1]);
    var d = Math.acos(Math.max(-1, Math.min(1, p1[0] * p2[0] + p1[1] * p2[1] + p1[2] * p2[2])));
    var out = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n, s1 = Math.sin((1 - t) * d) / Math.sin(d), s2 = Math.sin(t * d) / Math.sin(d);
      var x = s1 * p1[0] + s2 * p2[0], y = s1 * p1[1] + s2 * p2[1], z = s1 * p1[2] + s2 * p2[2];
      out.push([Math.atan2(x, z) / RAD, Math.asin(y) / RAD]);
    }
    return out;
  }
  function xyz(lon, lat) {
    var l = lon * RAD, f = lat * RAD;
    return [Math.cos(f) * Math.sin(l), Math.sin(f), Math.cos(f) * Math.cos(l)];
  }

  function iniciar() {
    var caja = document.querySelector('.globo');
    if (!caja) return;
    var gl, prog, tex, barco = null, lienzo = caja.querySelector('.globo-gl'), capa = caja.querySelector('.globo-capa');
    var ctx = capa.getContext('2d');
    var portada = document.querySelector('.portada');
    var rutas = DEST.map(function (d) { return arco(ENS, d.p, 140); });
    var vista = { lon: INICIO.lon, lat: INICIO.lat, vlon: 0, vlat: 0 };
    var capaLista = false, arrastre = null, ultimoToque = -1e9, t0 = performance.now(), visible = true, listo = false;
    var W = 0, H = 0, dpr = 1, R = 0, cx = 0, cy = 0;
    function tocado() { if (portada) portada.classList.add('tocado'); }

    // --- WebGL ---
    try { gl = lienzo.getContext('webgl', { antialias: true, premultipliedAlpha: true, alpha: true }); } catch (e) { gl = null; }
    if (gl) {
      var vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
      var fs = [
        'precision highp float;',
        'uniform sampler2D tex;uniform vec2 c;uniform float r;uniform vec2 rot;',
        'const float PI=3.14159265;',
        'void main(){',
        ' vec2 q=(gl_FragCoord.xy-c)/r; float d=length(q);',
        ' float glow=smoothstep(1.16,1.0,d)*(1.-smoothstep(0.98,1.0,d));',
        ' vec4 halo=vec4(vec3(.36,.68,1.)*glow*.55,glow*.55);',
        ' if(d>1.){gl_FragColor=halo;return;}',
        ' float z=sqrt(1.-d*d);',
        ' float y1=q.y*cos(rot.y)+z*sin(rot.y); float z1=-q.y*sin(rot.y)+z*cos(rot.y);',
        ' float lat=asin(clamp(y1,-1.,1.)); float lon=rot.x+atan(q.x,z1);',
        ' vec2 uv=vec2(fract(lon/(2.*PI)),(PI*.5-lat)/PI);',
        ' vec3 col=texture2D(tex,uv).rgb;',
        ' col=pow(col,vec3(.82))*1.08;',
        ' vec3 n=vec3(q,z); float dif=.55+.55*max(dot(n,normalize(vec3(-.2,.35,1.))),0.);',
        ' col*=dif*mix(.6,1.,sqrt(z));',
        ' col+=vec3(.25,.55,1.)*pow(1.-z,3.)*.55;',
        ' float a=smoothstep(1.,1.-1.6/r,d);',
        ' gl_FragColor=vec4(col*a,a)+halo*(1.-a);',
        '}'
      ].join('\n');
      var sh = function (t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null; };
      var v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
      if (v && f) {
        prog = gl.createProgram(); gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) gl = null;
      } else gl = null;
    }
    if (gl) {
      gl.useProgram(prog);
      var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      var U = { c: gl.getUniformLocation(prog, 'c'), r: gl.getUniformLocation(prog, 'r'), rot: gl.getUniformLocation(prog, 'rot') };
      var img = new Image();
      img.decoding = 'async';
      img.onload = function () {
        tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        var an = gl.getExtension('EXT_texture_filter_anisotropic');
        if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        listo = true; caja.classList.add('vivo');
      };
      img.src = caja.getAttribute('data-textura');

      // Barcos: segundo programa que dibuja el modelo 3D con la misma proyección del globo (ortográfica, radio R).
      // Cada vértice: posición int16 (×4096), normal int8 y color sRGB uint8 (12 bytes). Lo de abajo de la línea
      // de flotación no se dibuja, para que el casco quede «en el agua».
      var bvs = [
        'attribute vec3 p;attribute vec3 n;attribute vec3 col;',
        'uniform mat3 m;uniform vec3 t;uniform vec2 c;uniform float r;uniform vec2 sz;',
        'varying vec3 vc;varying float vy;varying float vl;',
        'void main(){',
        ' vec3 P=t+m*p; vec3 N=normalize(m*n);',
        ' vy=p.y; vc=col; vl=max(dot(N,normalize(vec3(-.2,.35,1.))),0.);',
        ' vec2 s=c+vec2(P.x,-P.y)*r;',
        ' gl_Position=vec4(s.x/sz.x*2.-1.,1.-s.y/sz.y*2.,-P.z*.5,1.);',
        '}'
      ].join('\n');
      var bfs = 'precision mediump float;uniform float a;varying vec3 vc;varying float vy;varying float vl;' +
        'void main(){if(vy<-60.)discard;gl_FragColor=vec4(vc*(.5+.62*vl)*a,a);}';
      var bv = sh(gl.VERTEX_SHADER, bvs), bf = sh(gl.FRAGMENT_SHADER, bfs);
      if (bv && bf) {
        var bp = gl.createProgram(); gl.attachShader(bp, bv); gl.attachShader(bp, bf); gl.linkProgram(bp);
        if (gl.getProgramParameter(bp, gl.LINK_STATUS)) {
          barco = {
            prog: bp, buf: null, n: 0,
            L: { p: gl.getAttribLocation(bp, 'p'), n: gl.getAttribLocation(bp, 'n'), col: gl.getAttribLocation(bp, 'col') },
            U: { m: gl.getUniformLocation(bp, 'm'), t: gl.getUniformLocation(bp, 't'), c: gl.getUniformLocation(bp, 'c'),
                 r: gl.getUniformLocation(bp, 'r'), sz: gl.getUniformLocation(bp, 'sz'), a: gl.getUniformLocation(bp, 'a') }
          };
          var xhr = new XMLHttpRequest();
          xhr.open('GET', caja.getAttribute('data-barco'));
          xhr.responseType = 'arraybuffer';
          xhr.onload = function () {
            var ab = xhr.response;
            if (xhr.status !== 200 || !ab || ab.byteLength % 12) return;
            barco.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, barco.buf);
            gl.bufferData(gl.ARRAY_BUFFER, ab, gl.STATIC_DRAW);
            barco.n = ab.byteLength / 12;
          };
          xhr.send();
        }
      }
    }

    // --- tamaño ---
    function medir() {
      var r = caja.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height; R = Math.min(W, H) / 2 * 0.86; cx = W / 2; cy = H / 2;
      [lienzo, capa].forEach(function (c) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); });
      if (gl) gl.viewport(0, 0, lienzo.width, lienzo.height);
    }

    // --- proyección (igual que el sombreador) ---
    function proy(lon, lat) {
      var dl = (lon - vista.lon) * RAD, f = lat * RAD, f0 = vista.lat * RAD;
      var x = Math.cos(f) * Math.sin(dl), y = Math.sin(f), z = Math.cos(f) * Math.cos(dl);
      var y2 = y * Math.cos(f0) - z * Math.sin(f0), z2 = y * Math.sin(f0) + z * Math.cos(f0);
      return [cx + x * R, cy - y2 * R, z2];
    }

    // --- el avión de la ruta ---
    // Un avioncito de carga que va por la ruta de Ensenada a China continental, con su sombra en el mar (7/nov/2026).
    // Desde el 3/dic/2026 también hay barcos de pesca en 3D frente a Baja California (ver BARCOS).
    // Marco local en (lon, lat): x = este, y = sur, en px; se encoge hacia el borde como la Tierra.
    function marco(lon, lat, s) {
      var p = proy(lon, lat);
      if (p[2] < 0.06) return null;
      var d = 0.3, pe = proy(lon + d / Math.max(0.2, Math.cos(lat * RAD)), lat), pn = proy(lon, lat + d);
      var k = s / (R * d * RAD), e = [(pe[0] - p[0]) * k, (pe[1] - p[1]) * k], n = [(p[0] - pn[0]) * k, (p[1] - pn[1]) * k];
      [e, n].forEach(function (v) { var l = Math.hypot(v[0], v[1]) / s; if (l > 0 && l < 0.6) { v[0] *= 0.6 / l; v[1] *= 0.6 / l; } });   // que no se vuelva una raya en el borde
      ctx.setTransform(dpr * e[0], dpr * e[1], dpr * n[0], dpr * n[1], dpr * p[0], dpr * p[1]);
      ctx.globalAlpha = Math.min(1, (p[2] - 0.06) * 5) * Math.min(1, 0.55 + p[2]);
      return p;
    }
    function rumbo(a, b) {    // ángulo (rad, desde el este hacia el norte) de a a b
      var dl = ((b[0] - a[0] + 540) % 360) - 180;
      return Math.atan2(b[1] - a[1], dl * Math.cos(a[1] * RAD));
    }
    function forma(pts) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); }
    function avion(sombra) {
      ctx.fillStyle = sombra ? 'rgba(2,8,30,.4)' : '#F4F7FB';
      forma([1, 0, .9, .09, -.9, .08, -1, 0, -.9, -.08, .9, -.09]); ctx.fill();                       // fuselaje
      forma([.22, .1, -.32, .98, -.5, .98, -.2, .1, -.2, -.1, -.5, -.98, -.32, -.98, .22, -.1]); ctx.fill();   // alas
      forma([-.72, .06, -.98, .4, -1.06, .4, -.95, .05, -.95, -.05, -1.06, -.4, -.98, -.4, -.72, -.06]); ctx.fill();
      if (sombra) return;
      ctx.fillStyle = '#B8C3D3'; ctx.fillRect(.02, .3, .22, .1); ctx.fillRect(.02, -.4, .22, .1);   // motores
      ctx.fillStyle = '#0A2373'; forma([-.75, -.025, -1.02, -.025, -1.02, .025, -.75, .025]); ctx.fill();   // deriva
    }
    function avionRuta(t) {
      var s = Math.max(6, R / 34), ruta = rutas[0], g = (t / 42000) % 1, i = Math.max(1, Math.floor(g * (ruta.length - 1))), a = ruta[i - 1], b = ruta[i];
      var h = rumbo(a, b), fade = Math.min(1, g * 12, (1 - g) * 12);
      ctx.save();
      if (marco(b[0], b[1], s * 1.25)) { ctx.globalAlpha *= fade * .8; ctx.translate(.35, .55); ctx.rotate(-h); avion(true); }
      if (marco(b[0], b[1], s * 1.25)) { ctx.globalAlpha *= fade; ctx.rotate(-h); avion(false); }
      ctx.restore();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1;
    }

    // --- los barcos ---
    // Vector del mundo a la vista (el mismo giro que proy).
    function aVista(v) {
      var L = vista.lon * RAD, f0 = vista.lat * RAD;
      var x = v[0] * Math.cos(L) - v[2] * Math.sin(L), z = v[0] * Math.sin(L) + v[2] * Math.cos(L), y = v[1];
      return [x, y * Math.cos(f0) - z * Math.sin(f0), y * Math.sin(f0) + z * Math.cos(f0)];
    }
    function cruz(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
    function mezcla(a, ka, b, kb) { return [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb]; }
    function barcosDibujar(t) {
      if (!barco || !barco.n) return;
      var largo = Math.max(.064, 15 / R), k = largo / 7.32 / 4096;   // el modelo mide 7.32 de proa a popa
      gl.useProgram(barco.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, barco.buf);
      gl.enableVertexAttribArray(barco.L.p); gl.vertexAttribPointer(barco.L.p, 3, gl.SHORT, false, 12, 0);
      gl.enableVertexAttribArray(barco.L.n); gl.vertexAttribPointer(barco.L.n, 3, gl.BYTE, true, 12, 6);
      gl.enableVertexAttribArray(barco.L.col); gl.vertexAttribPointer(barco.L.col, 3, gl.UNSIGNED_BYTE, true, 12, 9);
      gl.uniform2f(barco.U.c, cx, cy); gl.uniform1f(barco.U.r, R); gl.uniform2f(barco.U.sz, W, H);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      BARCOS.forEach(function (b, i) {
        if (b.chico === false && R < 240) return;
        // dónde va: una vuelta lenta alrededor de su punto; la proa sigue la vuelta
        var g = 2 * Math.PI * (b.f + b.s * t / 1000 / b.per), c0 = Math.cos(b.p[1] * RAD);
        var lat = b.p[1] + b.r * Math.sin(g), lon = b.p[0] + b.r * Math.cos(g) / c0;
        var h = Math.atan2(-b.s * Math.sin(g), b.s * Math.cos(g));          // rumbo desde el norte hacia el este
        var bal = quieto ? 0 : .09 * Math.sin(t / 1150 + i * 2.1), cab = quieto ? 0 : .045 * Math.sin(t / 1730 + i * 1.3);
        var l = lon * RAD, f = lat * RAD;
        var U = [Math.cos(f) * Math.sin(l), Math.sin(f), Math.cos(f) * Math.cos(l)];
        var E = [Math.cos(l), 0, -Math.sin(l)], N = [-Math.sin(f) * Math.sin(l), Math.cos(f), -Math.sin(f) * Math.cos(l)];
        var F = mezcla(N, Math.cos(h), E, Math.sin(h)), X = cruz(U, F);
        var U1 = mezcla(U, Math.cos(bal), X, Math.sin(bal)), X1 = mezcla(X, Math.cos(bal), U, -Math.sin(bal));   // se mece de lado
        var F2 = mezcla(F, Math.cos(cab), U1, Math.sin(cab)), U2 = mezcla(U1, Math.cos(cab), F, -Math.sin(cab));  // y cabecea
        var T = aVista(U); if (T[2] < .06) return;
        var x = aVista(X1), u = aVista(U2), w = aVista(F2);
        gl.uniformMatrix3fv(barco.U.m, false, [x[0] * k, x[1] * k, x[2] * k, u[0] * k, u[1] * k, u[2] * k, w[0] * k, w[1] * k, w[2] * k]);
        gl.uniform3f(barco.U.t, T[0], T[1], T[2]);
        gl.uniform1f(barco.U.a, Math.min(1, (T[2] - .06) * 5));
        gl.drawArrays(gl.TRIANGLES, 0, barco.n);
      });
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.disableVertexAttribArray(barco.L.p); gl.disableVertexAttribArray(barco.L.n); gl.disableVertexAttribArray(barco.L.col);
    }

    // --- capa 2D ---
    function capaDibujar(t) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var lw = Math.max(1.6, R / 210);
      var dibujo = quieto ? 1 : Math.min(1, Math.max(0, (t - 400) / 2400));
      dibujo = 1 - Math.pow(1 - dibujo, 3);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      rutas.forEach(function (ruta, k) {
        var n = Math.floor((ruta.length - 1) * Math.max(0, Math.min(1, dibujo * 1.12 - k * .06)));
        ctx.strokeStyle = 'rgba(240,96,75,.95)'; ctx.lineWidth = lw;
        ctx.beginPath(); var dentro = false;
        for (var i = 0; i <= n; i++) {
          var p = proy(ruta[i][0], ruta[i][1]);
          if (p[2] > 0.02) { if (dentro) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); dentro = true; } else dentro = false;
        }
        ctx.stroke();
        // luz que viaja
        if (!quieto && dibujo >= 1) {
          var per = 6500, fase = ((t - 2800 - k * 2200) % per + per) % per / per;
          var cab = Math.floor(fase * (ruta.length - 1)), cola = 14;
          for (var j = Math.max(1, cab - cola); j <= cab; j++) {
            var a = proy(ruta[j - 1][0], ruta[j - 1][1]), b = proy(ruta[j][0], ruta[j][1]);
            if (a[2] <= 0.02 || b[2] <= 0.02) continue;
            var w = 1 - (cab - j) / cola;
            ctx.strokeStyle = 'rgba(91,186,238,' + (0.45 * w) + ')'; ctx.lineWidth = lw * 5 * w;
            ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,' + w + ')'; ctx.lineWidth = lw * 1.6;
            ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
          }
        }
      });
      if (dibujo >= 1) avionRuta(quieto ? 0 : t);
      // puntos y nombres
      // Los nombres van siempre, también en el teléfono (antes solo con el globo grande, R > 230: en el teléfono y en
      // pantallas chicas o con zoom no salían). En un globo chico la letra y la separación se achican.
      var fs = Math.max(11, Math.min(19, R / 22)), ks = Math.max(.72, fs / 19);
      function nombre(txt, x, y, al, peso, color) {
        ctx.font = peso + ' ' + fs + 'px ' + LETRA;
        ctx.textAlign = al; ctx.textBaseline = 'middle';
        ctx.lineWidth = Math.max(3, fs * .27); ctx.strokeStyle = 'rgba(6,22,74,.9)'; ctx.strokeText(txt, x, y);
        ctx.fillStyle = color || '#fff'; ctx.fillText(txt, x, y);
      }
      // Puntos y nombres quietos desde el primer cuadro (pedido del usuario: los nombres «aparecían» de golpe al terminar
      // de dibujarse las rutas). Ya no esperan a la ruta ni hacen ninguna animación.
      DEST.forEach(function (d) {
        var p = proy(d.p[0], d.p[1]); if (p[2] < 0.08) return;
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#F0604B'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(4, R / 80), 0, 7); ctx.fill(); ctx.stroke();
        nombre(d.n, p[0] + d.dx * ks, p[1] + d.dy * ks, d.a, 700);
        ctx.globalAlpha = 1;
      });
      var e = proy(ENS[0], ENS[1]);
      if (e[2] > 0.05) {
        var rr = Math.max(4.5, R / 70);
        if (!quieto) {
          var pl = ((t % 2800) / 2800);
          ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * (1 - pl)) + ')'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(e[0], e[1], rr * (1 + pl * 2.4), 0, 7); ctx.stroke();
        }
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#0A2373'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(e[0], e[1], rr, 0, 7); ctx.fill(); ctx.stroke();
        // A la izquierda del punto (3/dic/2026): abajo quedan los barcos, en la costa de Baja California.
        var ex = e[0] - rr - 9 * ks;
        nombre('Ensenada', ex, e[1] + fs * .55, 'right', 700); nombre('Baja California', ex, e[1] + fs * 1.7, 'right', 500, '#C9D6F0');
      }
      {
        var o = proy(-178, 12);
        if (o[2] > 0.2) { ctx.globalAlpha = .8; ctx.font = 'italic 500 ' + (fs * 1.05) + 'px ' + LETRA; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('O c é a n o   P a c í f i c o', o[0], o[1]); ctx.globalAlpha = 1; }
      }
    }

    // --- movimiento ---
    function limitar() {
      // fuera del límite el globo regresa como resorte
      var r = function (v, lim) { return v < lim[0] ? (lim[0] - v) : v > lim[1] ? (lim[1] - v) : 0; };
      var ra = r(vista.lat, LIM.lat);
      vista.lon = ((vista.lon % 360) + 360) % 360;
      if (ra) { vista.vlat *= .5; vista.lat += ra * .14; }
    }
    // Fuera de la pantalla el globo no pide cuadros (antes seguía pidiendo 60 por segundo sin dibujar): se apaga solo y
    // vuelve cuando la portada se ve otra vez.
    var corriendo = false;
    function arrancar() { if (!corriendo) { corriendo = true; requestAnimationFrame(cuadro); } }
    function cuadro(ahora) {
      if (!visible && !arrastre) { corriendo = false; return; }
      if (visible) {
        var t = ahora - t0;
        if (!arrastre) {
          vista.lon += vista.vlon; vista.lat += vista.vlat;
          vista.vlon *= 0.94; vista.vlat *= 0.94;
          if (Math.abs(vista.vlon) < 0.002) vista.vlon = 0;
          if (Math.abs(vista.vlat) < 0.002) vista.vlat = 0;
          // en reposo, el globo se mece despacio (si el equipo permite movimiento)
          if (!quieto && ahora - ultimoToque > 8000 && !vista.vlon && !vista.vlat) {
            var meta = INICIO.lon + Math.sin(t / 9000) * 6, lejos = Math.abs(dlonA(vista.lon, INICIO.lon)) > 20;
            vista.lon += dlonA(vista.lon, meta) * (lejos ? 0.02 : 0.006);
            vista.lat += (INICIO.lat - vista.lat) * 0.006;
          }
          limitar();
        }
        if (gl && listo) {
          gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
          gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
          gl.uniform2f(U.c, cx * dpr, lienzo.height - cy * dpr);
          gl.uniform1f(U.r, R * dpr);
          gl.uniform2f(U.rot, vista.lon * RAD, vista.lat * RAD);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          barcosDibujar(quieto ? 0 : t);
        }
        capaDibujar(t);
        if (!capaLista) { capaLista = true; caja.classList.add('capa-lista'); }
      }
      requestAnimationFrame(cuadro);
    }

    // --- arrastre (ratón, dedo y teclado) ---
    if (gl) {
      caja.addEventListener('pointerdown', function (e) {
        if (e.button > 0) return;
        arrastre = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
        vista.vlon = vista.vlat = 0; ultimoToque = performance.now();
        caja.classList.add('arrastrando'); tocado();
        try { caja.setPointerCapture(e.pointerId); } catch (_) {}
      });
      caja.addEventListener('pointermove', function (e) {
        if (!arrastre || e.pointerId !== arrastre.id) return;
        var k = 57 / R, dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y, ahora = performance.now();
        var dt = Math.max(8, ahora - arrastre.t);
        var dlon = -dx * k, dlat = e.pointerType === 'touch' ? 0 : dy * k;
        var borde = function (v, lim, d) { var fuera = (v < lim[0] && d < 0) || (v > lim[1] && d > 0); return fuera ? d * .25 : d; };
        dlat = borde(vista.lat, LIM.lat, dlat);
        vista.lon = vista.lon + dlon;
        vista.lat = Math.max(LIM.lat[0] - 3, Math.min(LIM.lat[1] + 3, vista.lat + dlat));
        vista.vlon = dlon * 16 / dt; vista.vlat = dlat * 16 / dt;
        arrastre.x = e.clientX; arrastre.y = e.clientY; arrastre.t = ahora; ultimoToque = ahora;
      });
      var soltar = function () { arrastre = null; caja.classList.remove('arrastrando'); ultimoToque = performance.now(); };
      caja.addEventListener('pointerup', soltar);
      caja.addEventListener('pointercancel', soltar);
      caja.addEventListener('keydown', function (e) {
        var paso = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, 3], ArrowDown: [0, -3] }[e.key];
        if (!paso) return;
        e.preventDefault(); vista.vlon = paso[0] * .12; vista.vlat = paso[1] * .12; ultimoToque = performance.now();
        if ((vista.lat <= LIM.lat[0] && paso[1] < 0) || (vista.lat >= LIM.lat[1] && paso[1] > 0)) vista.vlat = 0;
        tocado();
      });
    } else {
      caja.removeAttribute('tabindex');
      caja.classList.add('sin-gl'); if (portada) portada.classList.add('sin-gl');
    }

    if ('IntersectionObserver' in window && portada) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) arrancar(); }, { threshold: 0 }).observe(portada);
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) t0 = performance.now() - 6000; });
    medir();
    window.addEventListener('resize', medir);
    // Si la caja del globo cambia de tamaño sin que cambie la ventana (la página termina de acomodarse, la barra del
    // navegador se esconde), se vuelve a medir; antes el globo se quedaba con la medida vieja hasta mover la pantalla.
    if ('ResizeObserver' in window) new ResizeObserver(function () { var r = caja.getBoundingClientRect(); if (Math.abs(r.width - W) > .5 || Math.abs(r.height - H) > .5) medir(); }).observe(caja);
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(arrancar);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
