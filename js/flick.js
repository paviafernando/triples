/* Triples — gesto de tiro "flick" (estilo Football Strike / Worms):
   la fuerza sale de la velocidad del dedo + el largo del gesto; la dirección, del final del movimiento.
   Dibuja una estela que se afina, un anillo de potencia en vivo y chispas al soltar. */
'use strict';
function Flick(opts) {
  this.o = opts || {};
  this.pts = []; this.active = false; this.power = 0; this.peak = 0; this.vy = 0; this.vx = 0;
  this.ghost = []; this.sparks = []; this.lastTick = 0; this.ball = null; this.res = null; this.relT = -9;
}
Flick.IDEAL_D = 0.28;   // largo ideal (fracción del alto de pantalla)
Flick.IDEAL_V = 1.9;    // velocidad ideal (altos de pantalla por segundo)
/* dir: hacia dónde es "adelante" en pantalla (vector unitario, y hacia abajo). Por defecto arriba.
   En el modo "Al aro" es la dirección de la pelota al aro: se mide todo a lo largo de esa línea. */
Flick.prototype.al = function (ax, ay, bx, by) { return ((bx - ax) * this.dx + (by - ay) * this.dy) / this.H; };
Flick.prototype.pp = function (ax, ay, bx, by) { return ((bx - ax) * -this.dy + (by - ay) * this.dx) / this.H; };
Flick.prototype.start = function (x, y, H, dir, ideal) {
  var now = performance.now() / 1000;
  this.idD = ideal || Flick.IDEAL_D; this.idV = ideal ? ideal * 3.4 : Flick.IDEAL_V; // en "Al aro" el largo ideal es la distancia al aro
  this.wD = this.o.shape ? 0.58 : 0.42;
  var L = dir ? Math.hypot(dir.x, dir.y) : 0; this.dx = L ? dir.x / L : 0; this.dy = L ? dir.y / L : -1;
  this.H = H; this.x0 = x; this.y0 = y; this.active = true; this.pts = [{ x: x, y: y, t: now }];
  this.power = 0; this.peak = 0; this.vx = 0; this.vy = 0; this.res = null; this.ticks = {};
  this.ball = { x: x, y: y, vx: 0, vy: 0, sx: 1, sy: 1 };
};
Flick.prototype.move = function (x, y) {
  if (!this.active) return;
  var now = performance.now() / 1000, p = this.pts[this.pts.length - 1], dt = Math.max(0.004, now - p.t);
  var ivx = this.pp(p.x, p.y, x, y) / dt, ivy = this.al(p.x, p.y, x, y) / dt;  // ivy: a lo largo de la dirección, ivx: de costado
  var k = Math.min(1, dt / 0.05);                                        // suavizado ~50 ms
  this.vx += (ivx - this.vx) * k; this.vy += (ivy - this.vy) * k;
  this.pts.push({ x: x, y: y, t: now, v: Math.hypot(ivx, ivy) });
  if (this.pts.length > 90) this.pts.shift();
  if (this.vy > this.peak) this.peak = this.vy;
  this.power = this.calc();
  // vibración suave al cruzar umbrales (como un "clic" de carga)
  var th = [0.5, 0.88, 1.15], self = this;
  th.forEach(function (v, i) { if (self.power >= v && !self.ticks[i]) { self.ticks[i] = 1; try { navigator.vibrate && navigator.vibrate(i === 2 ? 25 : 8); } catch (e) {} } });
};
Flick.prototype.calc = function () {
  var last = this.pts[this.pts.length - 1], d = Math.max(0, this.al(this.x0, this.y0, last.x, last.y));
  // velocidad reciente (últimos 110 ms): mezcla de la actual y el pico, así un latigazo corto también vale
  var now = last.t, sp = 0, n = 0;
  for (var i = this.pts.length - 1; i > 0 && now - this.pts[i].t < 0.11; i--) { sp += this.al(this.pts[i - 1].x, this.pts[i - 1].y, this.pts[i].x, this.pts[i].y) / Math.max(0.004, this.pts[i].t - this.pts[i - 1].t); n++; }
  sp = n ? sp / n : 0;
  var v = Math.max(sp, this.peak * 0.85);
  return this.wD * Math.min(2.2, d / this.idD) + (1 - this.wD) * Math.min(2.2, v / this.idV);
};
/* Termina el gesto: devuelve {pe, ae, power} o null si fue muy corto */
Flick.prototype.end = function () {
  if (!this.active) return null; this.active = false;
  var last = this.pts[this.pts.length - 1], d = this.al(this.x0, this.y0, last.x, last.y);
  this.ghost = this.pts.slice(); this.relT = performance.now() / 1000;
  if (d < 0.05 || this.pts.length < 3) { this.res = null; return null; }
  var pw = this.calc();
  // dirección: 60 % el final del gesto, 40 % el total
  var a = this.pts[Math.max(0, this.pts.length - 6)], devEnd = Math.atan2(this.pp(a.x, a.y, last.x, last.y), this.al(a.x, a.y, last.x, last.y)), devAll = Math.atan2(this.pp(this.x0, this.y0, last.x, last.y), this.al(this.x0, this.y0, last.x, last.y));
  var dev = (this.o.shape ? devAll : devEnd * 0.6 + devAll * 0.4) * 180 / Math.PI;
  if (this.o.dead) dev = dev > 0 ? Math.max(0, dev - this.o.dead) : Math.min(0, dev + this.o.dead); // tolerancia (modo Al aro)
  var svx = this.vy * this.dx + this.vx * -this.dy, svy = this.vy * this.dy + this.vx * this.dx; // velocidad en pantalla
  for (var i = 0; i < 26; i++) { var an = Math.random() * Math.PI * 2, s = 120 + Math.random() * 380; this.sparks.push({ x: last.x, y: last.y, vx: Math.cos(an) * s + svx * this.H * 0.15, vy: Math.sin(an) * s + svy * this.H * 0.2, life: 0.5 + Math.random() * 0.3, max: 0.8 }); }
  if (this.ball) { var bv = Math.max(0.8, this.vy) / Math.max(0.1, this.vy); this.ball.vx = svx * bv * this.H * 0.6; this.ball.vy = svy * bv * this.H * 0.9; this.ball.fly = true; }
  var vEnd = Math.max(0, this.vy), early = 0, ne = 0;
  for (var j = this.pts.length - 1; j > 0; j--) { var age = last.t - this.pts[j].t; if (age > 0.12 && age < 0.3) { early += this.al(this.pts[j - 1].x, this.pts[j - 1].y, this.pts[j].x, this.pts[j].y) / Math.max(0.004, this.pts[j].t - this.pts[j - 1].t); ne++; } }
  early = ne ? early / ne : vEnd;
  var snap = Math.max(0, Math.min(2, (vEnd - early) / Flick.IDEAL_V));           // aceleró al final = golpe de muñeca
  var curve = Math.abs(devEnd - devAll) * 180 / Math.PI;                       // trazo curvo
  var spin = -(3 + Math.min(2.4, vEnd / Flick.IDEAL_V) * 7 + snap * 6 + Math.min(30, curve) * 0.15);
  var shp = this.o.shape ? this.shape() : null;
  if (shp && shp.loop) spin = shp.loopSpin;
  this.res = { power: pw, dev: dev, arc: shp ? shp.arc : null, loop: shp ? shp.loop : 0, peak: shp ? shp.ratio : 0, pe: (pw - 1) * 0.07, ae: dev * (this.o.aeK || 0.12), spin: Math.max(shp && shp.loop ? -45 : -26, spin), rot: this.ball ? this.ball.rot || 0 : 0 };
  return this.res;
};
/* Forma del trazo (modo Al aro): qué tan alto es el pico (→ parábola más alta) y si hizo un rulo (→ efecto).
   En pantalla y crece hacia abajo: un giro horario de la pelota con el aro a la derecha es efecto hacia adelante (topspin). */
Flick.prototype.shape = function () {
  var P = this.pts, a = P[0], z = P[P.length - 1], cx = z.x - a.x, cy = z.y - a.y, L = Math.hypot(cx, cy) || 1;
  var nx = cy / L, ny = -cx / L; if (ny > 0) { nx = -nx; ny = -ny; }   // normal "hacia arriba"
  var hmax = 0, turn = 0, ph = null, lx = a.x, ly = a.y;
  for (var i = 1; i < P.length; i++) {
    var h = (P[i].x - a.x) * nx + (P[i].y - a.y) * ny; if (h > hmax) hmax = h;
    var dx = P[i].x - lx, dy = P[i].y - ly; if (dx * dx + dy * dy < 16) continue;
    var hd = Math.atan2(dy, dx); if (ph !== null) { var d = hd - ph; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; turn += d; }
    ph = hd; lx = P[i].x; ly = P[i].y;
  }
  var ratio = Math.min(1, hmax / L), loop = Math.abs(turn) > 4.4 ? (turn > 0 ? 1 : -1) : 0;
  return { ratio: ratio, arc: 44 + Math.min(0.9, ratio) * 30, turn: turn, loop: loop, loopSpin: loop * Math.min(42, 20 + (Math.abs(turn) - 4.4) * 5) };
};
Flick.prototype.cancel = function () { this.active = false; this.pts = []; this.ghost = []; };
Flick.prototype.preview = function () { return this.active && this.pts.length > 2 ? { pe: (this.power - 1) * 0.07, power: this.power, arc: this.o.shape && this.pts.length > 4 ? this.shape().arc : null } : null; };

/* ---------- dibujo ---------- */
// opts: {ballX, ballY, r, fire, drawBall(ctx,x,y,r), zone:[min,max]}
Flick.prototype.draw = function (c, dt, o) {
  var now = performance.now() / 1000, fire = o.fire;
  // pelota "de mano": sigue al dedo con un resorte, se estira con la velocidad y sale volando al soltar
  var b = this.ball, r = o.r;
  if (!b) { b = { x: o.ballX, y: o.ballY }; }
  if (this.active) {
    var last = this.pts[this.pts.length - 1];
    b.x += (last.x - b.x) * Math.min(1, dt * 18); b.y += (last.y - b.y) * Math.min(1, dt * 18);
    var sp = Math.min(1, Math.hypot(this.vx, this.vy) / 4);
    b.sy = 1 + sp * 0.35; b.sx = 1 - sp * 0.2;
    b.rot = (b.rot || 0) - (this.vy * 9 + this.vx * 5) * dt; // rueda con el dedo
  } else if (b.fly) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.vy += this.H * 0.4 * dt; b.rot = (b.rot || 0) + (this.res ? this.res.spin : -10) * dt; b.sx = b.sy = Math.max(0, 1 - (now - this.relT) * 2.2);
    if (b.sx <= 0) { b.fly = false; this.ball = null; b = null; }
  } else if (o.noIdle) { b = null; } else { b = { x: o.ballX, y: o.ballY, sx: 1 + Math.sin(now * 5) * 0.03, sy: 1 - Math.sin(now * 5) * 0.03 }; }

  // estela: cinta que se afina, con brillo; la cola se desvanece por edad
  var TL = this.o.trail || 0.28, trail = this.active ? this.pts : this.ghost, life = this.active ? TL : Math.max(0, TL - (now - this.relT));
  if (trail.length > 1 && life > 0) {
    var seg = [];
    for (var i = 0; i < trail.length; i++) { var age = (this.active ? now : this.relT) - trail[i].t; if (age < TL) seg.push(trail[i]); }
    if (!this.active) { var cut = Math.floor(seg.length * Math.min(1, (now - this.relT) / TL)); seg = seg.slice(cut); }
    if (seg.length > 1) {
      var W = r * 1.15;
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
      for (var pass = 0; pass < 2; pass++) {
        for (var j = 1; j < seg.length; j++) {
          var k = j / (seg.length - 1), p0 = seg[j - 1], p1 = seg[j], vel = Math.min(1, (p1.v || 0) / 4);
          var wd = W * (0.15 + 0.85 * k) * (0.7 + vel * 0.5);
          c.globalAlpha = (0.25 + 0.75 * k) * (this.active ? 1 : life / TL);
          if (pass === 0) { c.strokeStyle = fire ? 'rgba(255,90,0,.55)' : 'rgba(80,200,255,.45)'; c.lineWidth = wd * 2.1; c.shadowColor = fire ? '#ff6a00' : '#5fd0ff'; c.shadowBlur = 18; }
          else { c.strokeStyle = fire ? '#ffe08a' : '#ffffff'; c.lineWidth = wd * 0.8; c.shadowBlur = 0; }
          c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.stroke();
        }
      }
      c.restore();
    }
  }
  // anillo de potencia alrededor del punto de inicio (como la barra de carga de Worms)
  if (this.active && this.pts.length > 1) {
    var R = r * 2.1, cx = this.x0, cy = this.y0, pw = Math.min(2, this.power), z = o.zone || [0.9, 1.1];
    var a0 = Math.PI * 0.75, span = Math.PI * 1.5, ang = function (v) { return a0 + span * Math.min(1, v / 2); };
    c.save(); c.lineCap = 'round';
    c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = r * 0.55; c.beginPath(); c.arc(cx, cy, R, a0, a0 + span); c.stroke();
    c.strokeStyle = 'rgba(60,220,120,.55)'; c.lineWidth = r * 0.55; c.beginPath(); c.arc(cx, cy, R, ang(z[0]), ang(z[1])); c.stroke();
    var good = pw >= z[0] && pw <= z[1], col = good ? '#3cff8a' : pw < z[0] ? '#ffd23f' : '#ff4d4d';
    c.strokeStyle = col; c.lineWidth = r * 0.34; c.shadowColor = col; c.shadowBlur = good ? 22 : 8;
    c.beginPath(); c.arc(cx, cy, R, a0, ang(pw)); c.stroke();
    // punta brillante
    var ea = ang(pw); c.fillStyle = '#fff'; c.beginPath(); c.arc(cx + Math.cos(ea) * R, cy + Math.sin(ea) * R, r * 0.22, 0, 7); c.fill();
    c.shadowBlur = 0; c.font = '900 ' + Math.round(r * 0.75) + 'px Impact, "Arial Black", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 4;
    var lbl = pw < 0.35 ? '' : good ? '¡JUSTO!' : pw < z[0] ? 'MÁS' : '¡FUERTE!';
    if (lbl && window.T) lbl = T(lbl);
    if (lbl) { var ly = cy - R - r * 0.9; c.strokeText(lbl, cx, ly); c.fillText(lbl, cx, ly); }
    c.restore();
  }
  // chispas al soltar
  for (var s = this.sparks.length - 1; s >= 0; s--) {
    var q = this.sparks[s]; q.life -= dt; if (q.life <= 0) { this.sparks.splice(s, 1); continue; }
    q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 600 * dt; q.vx *= 0.96;
    var kk = q.life / q.max; c.fillStyle = fire ? 'rgba(255,' + (120 + 120 * kk | 0) + ',40,' + kk + ')' : 'rgba(255,255,' + (180 + 70 * kk | 0) + ',' + kk + ')';
    c.beginPath(); c.arc(q.x, q.y, Math.max(0.5, r * 0.12 * kk), 0, 7); c.fill();
  }
  // pelota
  if (b && o.drawBall) { c.save(); c.translate(b.x, b.y); c.rotate(this.active ? Math.atan2(this.vx, this.vy) * 0.5 : 0); c.scale(b.sx || 1, b.sy || 1); c.rotate(b.rot || 0); o.drawBall(c, 0, 0, r); c.restore(); }
};
Flick.prototype.busy = function () { return this.active || this.sparks.length > 0 || (this.ball && this.ball.fly) || (performance.now() / 1000 - this.relT) < 0.3; };

/* ---------- Tirachinas: apoyás, tirás hacia ABAJO (como estirar una gomera) y soltás.
   Cuánto estirás = fuerza; si estirás para un costado, apunta para el otro. Se puede ajustar antes de soltar. */
function Pull() { this.active = false; this.sparks = []; this.relT = -9; this.power = 0; this.ball = null; }
Pull.IDEAL = 0.22; // estiramiento justo (fracción del alto)
Pull.prototype.start = function (x, y, H) { this.H = H; this.x0 = x; this.y0 = y; this.x = x; this.y = y; this.active = true; this.power = 0; this.t0 = performance.now(); this.ticks = {}; };
Pull.prototype.move = function (x, y) {
  if (!this.active) return; this.x = x; this.y = y;
  var d = Math.max(0, (y - this.y0)) / this.H; this.power = Math.min(2, d / Pull.IDEAL);
  var self = this; [0.5, 0.9, 1.12].forEach(function (v, i) { if (self.power >= v && !self.ticks[i]) { self.ticks[i] = 1; try { navigator.vibrate && navigator.vibrate(i === 2 ? 25 : 8); } catch (e) {} } });
};
Pull.prototype.dev = function () { return Math.atan2(-(this.x - this.x0), Math.max(1, this.y - this.y0)) * 180 / Math.PI; };
Pull.prototype.end = function () {
  if (!this.active) return null; this.active = false; this.relT = performance.now() / 1000;
  if (this.power < 0.2) return null;
  for (var i = 0; i < 20; i++) { var an = -Math.PI / 2 + (Math.random() - 0.5) * 1.6, s = 200 + Math.random() * 300; this.sparks.push({ x: this.x0, y: this.y0, vx: Math.cos(an) * s, vy: Math.sin(an) * s, life: 0.6, max: 0.6 }); }
  this.ball = { x: this.x, y: this.y, vx: (this.x0 - this.x) * 8, vy: (this.y0 - this.y) * 9, fly: true };
  var held = (performance.now() - this.t0) / 1000;
  return { power: this.power, pe: (this.power - 1) * 0.06, ae: this.dev() * 0.12, spin: -(6 + Math.min(1.6, this.power) * 7), rot: 0, held: held };
};
if (typeof Image !== 'undefined') { Pull.fork = new Image(); Pull.fork.src = '/assets/ui/t_horquilla.webp'; }
Pull.prototype.cancel = function () { this.active = false; };
Pull.prototype.preview = function () { return this.active && this.power > 0.05 ? { pe: (this.power - 1) * 0.06, power: this.power, ae: this.dev() * 0.12 } : null; };
Pull.prototype.busy = function () { return this.active || this.sparks.length > 0 || (this.ball && this.ball.fly); };
Pull.prototype.draw = function (c, dt, o) {
  var r = o.r, ax = this.active ? this.x0 : o.ballX, ay = this.active ? this.y0 : o.ballY, now = performance.now() / 1000;
  if (this.active) {
    var bx = this.x, by = this.y, pw = this.power, z = o.zone || [0.9, 1.1], good = pw >= z[0] && pw <= z[1];
    var col = good ? '#3cff8a' : pw < z[0] ? '#ffd23f' : '#ff4d4d';
    // horquilla (imagen si está cargada; las puntas quedan en ax±1.6r)
    c.save(); c.lineCap = 'round';
    var FK = Pull.fork;
    if (FK && FK.complete && FK.naturalWidth) { var fw = r * 3.2 / 0.94, fh = fw * FK.naturalHeight / FK.naturalWidth; c.drawImage(FK, ax - fw / 2, ay - r * 0.6 - fh * 0.06, fw, fh); }
    else { c.strokeStyle = '#6b3b16'; c.lineWidth = r * 0.35;
    c.beginPath(); c.moveTo(ax - r * 1.6, ay - r * 0.6); c.lineTo(ax - r * 1.1, ay + r * 0.4); c.moveTo(ax + r * 1.6, ay - r * 0.6); c.lineTo(ax + r * 1.1, ay + r * 0.4); c.stroke(); }
    // gomas
    c.strokeStyle = col; c.lineWidth = Math.max(3, r * (0.32 - Math.min(0.2, pw * 0.08)));
    c.beginPath(); c.moveTo(ax - r * 1.6, ay - r * 0.6); c.lineTo(bx, by); c.lineTo(ax + r * 1.6, ay - r * 0.6); c.stroke();
    // flecha de dirección (para dónde va a salir)
    var dx = ax - bx, dy = ay - by, L = Math.hypot(dx, dy) || 1, len = r * (2 + pw * 2.4);
    var ex = ax + dx / L * len, ey = ay + dy / L * len;
    c.strokeStyle = col; c.lineWidth = r * 0.28; c.shadowColor = col; c.shadowBlur = good ? 20 : 6;
    c.beginPath(); c.moveTo(ax, ay - r); c.lineTo(ex, ey); c.stroke();
    var a = Math.atan2(ey - ay, ex - ax); c.fillStyle = col;
    c.beginPath(); c.moveTo(ex + Math.cos(a) * r * 0.8, ey + Math.sin(a) * r * 0.8); c.lineTo(ex + Math.cos(a + 2.4) * r * 0.7, ey + Math.sin(a + 2.4) * r * 0.7); c.lineTo(ex + Math.cos(a - 2.4) * r * 0.7, ey + Math.sin(a - 2.4) * r * 0.7); c.fill();
    c.shadowBlur = 0;
    // barra de fuerza al costado
    var bh = r * 6, bxx = ax + r * 2.6, byy = ay - bh / 2;
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(bxx, byy, r * 0.6, bh);
    c.fillStyle = 'rgba(60,220,120,.5)'; c.fillRect(bxx, byy + bh * (1 - z[1] / 2), r * 0.6, bh * (z[1] - z[0]) / 2);
    c.fillStyle = col; c.fillRect(bxx, byy + bh * (1 - Math.min(2, pw) / 2), r * 0.6, bh * Math.min(2, pw) / 2);
    var lbl = pw < 0.3 ? '' : good ? '¡JUSTO!' : pw < z[0] ? 'MÁS' : '¡FUERTE!'; if (lbl && window.T) lbl = T(lbl);
    if (lbl) { c.font = '900 ' + Math.round(r * 0.75) + 'px Impact, "Arial Black", sans-serif'; c.textAlign = 'center'; c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 4; c.strokeText(lbl, ax, ay - r * 2.6); c.fillText(lbl, ax, ay - r * 2.6); }
    c.restore();
    if (o.drawBall) { c.save(); c.translate(bx, by); c.scale(1 - pw * 0.08, 1 + pw * 0.08); o.drawBall(c, 0, 0, r); c.restore(); }
  } else {
    if (this.ball && this.ball.fly) { var b = this.ball, k = now - this.relT; b.x += b.vx * dt; b.y += b.vy * dt; var s2 = Math.max(0, 1 - k * 2.5); if (s2 <= 0) b.fly = false; else if (o.drawBall) { c.save(); c.translate(b.x, b.y); c.scale(s2, s2); o.drawBall(c, 0, 0, r); c.restore(); } }
    else if (o.drawBall) { var bob = Math.sin(now * 4) * r * 0.08; c.save(); c.globalAlpha = 0.35; c.strokeStyle = '#fff'; c.setLineDash([6, 6]); c.lineWidth = 3; c.beginPath(); c.moveTo(ax, ay + r * 1.4); c.lineTo(ax, ay + r * 4); c.stroke(); c.setLineDash([]); c.restore(); c.save(); c.translate(ax, ay + bob); o.drawBall(c, 0, 0, r); c.restore(); }
  }
  for (var s = this.sparks.length - 1; s >= 0; s--) { var q = this.sparks[s]; q.life -= dt; if (q.life <= 0) { this.sparks.splice(s, 1); continue; } q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 500 * dt; var kk = q.life / q.max; c.fillStyle = 'rgba(255,240,180,' + kk + ')'; c.beginPath(); c.arc(q.x, q.y, Math.max(0.5, r * 0.12 * kk), 0, 7); c.fill(); }
};
