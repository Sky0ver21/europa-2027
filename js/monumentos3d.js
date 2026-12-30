/* ===========================================================
   EUROPA 2027 — MONUMENTOS ÍCONES em 3D (modelados à mão)
   Three.js. Medidas e proporções REAIS (fontes pesquisadas).
   Cada builder devolve um THREE.Group em METROS, eixo Y pra cima,
   base no y=0, fachada principal virada pra +Z, centrado em (0,0).
   Integra como camada custom do MapLibre (ver mundo3d.js).
   API: Monumentos3D.suportado(id) / .construir(id) / .view(id)
        / .animar(id, grupo, tSeg)
   =========================================================== */
window.Monumentos3D = (function () {
  'use strict';

  /* ---------- texturas procedurais (sem arquivos externos) ---------- */
  const _texCache = {};
  function ruido(ctx, w, h, cor, alpha, dens) {
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.random() < dens) {
        const v = (Math.random() - 0.5) * alpha;
        d[i] = Math.max(0, Math.min(255, d[i] + v * cor[0]));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + v * cor[1]));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + v * cor[2]));
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  function texturaPedra(opts) {
    const key = 'p' + JSON.stringify(opts);
    if (_texCache[key]) return _texCache[key];
    const o = opts || {}, w = 256, h = 256;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = o.base || '#e9e2d0'; ctx.fillRect(0, 0, w, h);
    // manchas suaves (envelhecimento)
    const man = o.manchas || 40;
    for (let i = 0; i < man; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 8 + Math.random() * 46;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, (o.mancha || 'rgba(120,108,86,0.10)'));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
    // veios (mármore) opcional
    if (o.veios) {
      ctx.strokeStyle = o.veios; ctx.lineWidth = 0.7;
      for (let i = 0; i < 18; i++) {
        ctx.globalAlpha = 0.25 + Math.random() * 0.3;
        ctx.beginPath();
        let x = Math.random() * w, y = Math.random() * h; ctx.moveTo(x, y);
        for (let s = 0; s < 6; s++) { x += (Math.random() - 0.5) * 70; y += (Math.random() - 0.5) * 70; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // juntas de blocos (fiadas) opcional
    if (o.fiadas) {
      ctx.strokeStyle = o.junta || 'rgba(70,60,45,0.22)'; ctx.lineWidth = 1.2;
      const fh = h / (o.fiadas); let off = 0;
      for (let r = 0; r <= o.fiadas; r++) {
        const y = r * fh; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        const bw = w / (o.blocos || 5);
        for (let c = 0; c <= (o.blocos || 5); c++) {
          const x = c * bw + off; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + fh); ctx.stroke();
        }
        off = off ? 0 : bw / 2;
      }
    }
    ruido(ctx, w, h, [1, 1, 1], o.graoAlpha || 16, 0.5);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    _texCache[key] = t; return t;
  }

  function mat(opts) {
    const o = opts || {};
    const m = new THREE.MeshStandardMaterial({
      color: o.color || 0xe9e2d0,
      roughness: o.roughness != null ? o.roughness : 0.85,
      metalness: o.metalness != null ? o.metalness : 0.0,
      flatShading: !!o.flat
    });
    if (o.tex) { m.map = o.tex; if (o.rep) o.tex.repeat.set(o.rep[0], o.rep[1]); }
    if (o.envI != null) m.envMapIntensity = o.envI;
    return m;
  }

  /* ---------- peças arquitetônicas reutilizáveis ---------- */
  function colunaDorica(altura, rBase, rTopo, material) {
    const g = new THREE.Group();
    const seg = 14, pts = [];
    for (let i = 0; i <= seg; i++) {
      const f = i / seg;
      const r = THREE.MathUtils.lerp(rBase, rTopo, f) + Math.sin(f * Math.PI) * rBase * 0.035; // êntase
      pts.push(new THREE.Vector2(Math.max(0.01, r), f * altura));
    }
    const fuste = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), material);
    fuste.castShadow = true; g.add(fuste);
    // capitel dórico: equino + ábaco
    const equino = new THREE.Mesh(new THREE.CylinderGeometry(rTopo * 1.35, rTopo, altura * 0.055, 24), material);
    equino.position.y = altura + altura * 0.028; g.add(equino);
    const abaco = new THREE.Mesh(new THREE.BoxGeometry(rTopo * 2.9, altura * 0.05, rTopo * 2.9), material);
    abaco.position.y = altura + altura * 0.075; g.add(abaco);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  function colunaCorintia(altura, rBase, rTopo, material) {
    // fuste liso + capitel mais alto (aproximação coríntia/compósita)
    const g = colunaDorica(altura * 0.92, rBase, rTopo, material);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(rTopo * 1.1, rTopo * 0.95, altura * 0.12, 20), material);
    cap.position.y = altura * 0.98; g.add(cap);
    const sino = new THREE.Mesh(new THREE.CylinderGeometry(rTopo * 1.5, rTopo * 1.05, altura * 0.06, 20), material);
    sino.position.y = altura * 1.05; g.add(sino);
    return g;
  }

  // arco (vão) feito de um anel + pilastras — para o Coliseu/arcadas
  function arcada(larg, alt, prof, material) {
    const g = new THREE.Group();
    const rArco = larg * 0.42, py = alt - rArco;
    // bloco cheio e "fura" com a geometria do vão via dois pilares + verga curva
    const pilW = larg * 0.16;
    for (const sx of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(pilW, py, prof), material);
      pil.position.set(sx * (larg / 2 - pilW / 2), py / 2, 0); pil.castShadow = true; g.add(pil);
    }
    const arco = new THREE.Mesh(new THREE.TorusGeometry(rArco, pilW / 1.6, 8, 20, Math.PI), material);
    arco.rotation.z = 0; arco.position.set(0, py, 0);
    arco.scale.set(1, 1, prof / (pilW / 0.8)); arco.castShadow = true; g.add(arco);
    // enchimento acima do arco
    const topo = new THREE.Mesh(new THREE.BoxGeometry(larg, alt * 0.14, prof), material);
    topo.position.set(0, alt - alt * 0.07, 0); g.add(topo);
    return g;
  }

  function merloes(larg, prof, n, alt, esp, material) {
    // ameias no topo de um muro (perímetro)
    const g = new THREE.Group();
    const passo = larg / n;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(passo * 0.55, alt, esp), material);
      m.position.set(-larg / 2 + passo * (i + 0.5), alt / 2, 0); m.castShadow = true; g.add(m);
    }
    return g;
  }

  /* =================== MONUMENTOS =================== */
  const B = {};

  /* ---- PARTENON (mármore pentélico; estilóbato 69,5×30,9; colunas 10,4m; 8×17) ---- */
  B.partenon = function () {
    const g = new THREE.Group();
    const L = 69.5, W = 30.9, hCol = 10.4, rCol = 0.95;
    const marmore = mat({ color: 0xefe7d2, roughness: 0.78, tex: texturaPedra({ base: '#efe7d2', veios: 'rgba(150,135,100,0.5)', manchas: 30, graoAlpha: 12 }), rep: [2, 2] });
    // crepidoma: 3 degraus
    let bx = L + 4, bz = W + 4;
    for (let s = 0; s < 3; s++) {
      const h = 0.52, step = new THREE.Mesh(new THREE.BoxGeometry(bx, h, bz), marmore);
      step.position.y = s * h + h / 2; step.receiveShadow = true; step.castShadow = true; g.add(step);
      bx -= 1.3; bz -= 1.3;
    }
    const y0 = 3 * 0.52;
    // colunas no perímetro: 17 nos lados longos (x) e 8 nas fachadas curtas (z)
    const nLongo = 17, nCurto = 8;
    const stepX = L / (nLongo - 1), stepZ = W / (nCurto - 1);
    const col = colunaDorica(hCol, rCol, rCol * 0.8, marmore);
    const pos = [];
    for (let i = 0; i < nLongo; i++) { pos.push([-L / 2 + i * stepX, -W / 2]); pos.push([-L / 2 + i * stepX, W / 2]); }
    for (let j = 1; j < nCurto - 1; j++) { pos.push([-L / 2, -W / 2 + j * stepZ]); pos.push([L / 2, -W / 2 + j * stepZ]); }
    const inst = new THREE.Group();
    pos.forEach(p => { const c = col.clone(); c.position.set(p[0], y0, p[1]); inst.add(c); });
    g.add(inst);
    const yCap = y0 + hCol + hCol * 0.075;
    // entablamento (arquitrave+friso+cornija)
    const entH = 2.6;
    const ent = new THREE.Mesh(new THREE.BoxGeometry(L + 1.2, entH, W + 1.2), marmore);
    ent.position.y = yCap + entH / 2; ent.castShadow = true; ent.receiveShadow = true; g.add(ent);
    // cela interna (muro) pra dar profundidade
    const cela = new THREE.Mesh(new THREE.BoxGeometry(L * 0.74, hCol * 0.92, W * 0.6), mat({ color: 0xe6ddc6, roughness: 0.85 }));
    cela.position.y = y0 + hCol * 0.46; g.add(cela);
    // telhado de duas águas + frontões triangulares nas fachadas curtas (±X)
    const yEnt = yCap + entH, fAlt = 3.6, Wp = W + 1.2, Lp = L + 1.2;
    const triShape = new THREE.Shape();
    triShape.moveTo(-Wp / 2, 0); triShape.lineTo(Wp / 2, 0); triShape.lineTo(0, fAlt); triShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(triShape, { depth: Lp, bevelEnabled: false });
    const roof = new THREE.Mesh(roofGeo, marmore);
    roof.rotation.y = Math.PI / 2;        // seção no plano largura(Z)-altura(Y); comprimento ao longo de X
    roof.position.set(-Lp / 2, yEnt, 0);  // as tampas triangulares do prisma viram os frontões E/O
    roof.castShadow = true; roof.receiveShadow = true; g.add(roof);
    return g;
  };

  /* ---- COLISEU (elipse 188×156; altura 48,5; 80 arcos; ~1/3 da fachada de pé) ---- */
  B.coliseu = function () {
    const g = new THREE.Group();
    const a = 94, b = 78, Hext = 48.5; // semi-eixos externos
    const travertino = mat({ color: 0xd9cBa6, roughness: 0.9, tex: texturaPedra({ base: '#d8c8a0', manchas: 60, mancha: 'rgba(120,96,60,0.14)', graoAlpha: 18, fiadas: 7, blocos: 6 }), rep: [1, 1] });
    const travertino2 = mat({ color: 0xcdbd95, roughness: 0.92 });
    const N = 80;
    // anel externo: 4 níveis. Altura disponível por arco diminui.
    const niveis = [0, 12.2, 24.4, 36.6]; const hNivel = 12.2;
    for (let i = 0; i < N; i++) {
      const ang = (i / N) * Math.PI * 2;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const x = a * ca, z = b * sa;
      // o quanto desse setor ainda está "de pé": só ~1/3 (arco norte) vai até o topo
      const emPe = (ang < Math.PI * 0.72) || (ang > Math.PI * 1.9); // setor contínuo
      const altMax = emPe ? 4 : (1 + Math.floor(Math.random() * 2)); // nº de níveis
      // tangente para orientar o arco
      const tang = Math.atan2(b * ca, -a * sa);
      for (let n = 0; n < Math.min(4, altMax); n++) {
        const unit = arcada(14.0, hNivel, 5, n === 0 ? travertino : travertino2);
        unit.position.set(x, niveis[n], z);
        unit.rotation.y = -tang + Math.PI / 2;
        // leve inclinação externa some; manter reto
        g.add(unit);
      }
      // ático sólido no topo onde está de pé
      if (emPe) {
        const at = new THREE.Mesh(new THREE.BoxGeometry(14.2, Hext - 36.6, 4.2), travertino);
        at.position.set(x, 36.6 + (Hext - 36.6) / 2, z); at.rotation.y = -tang + Math.PI / 2; at.castShadow = true; g.add(at);
      }
    }
    // cavea interna (arquibancadas) — anéis elípticos escalonados
    const grad = mat({ color: 0xbfb089, roughness: 0.95 });
    for (let r = 0; r < 7; r++) {
      const f = r / 7;
      const ai = (a - 10) * (0.5 + f * 0.5), bi = (b - 10) * (0.5 + f * 0.5);
      const ring = new THREE.Mesh(new THREE.TorusGeometry((ai + bi) / 2, 2.2, 6, 64), grad);
      ring.scale.set(ai / ((ai + bi) / 2), bi / ((ai + bi) / 2), 1);
      ring.rotation.x = Math.PI / 2; ring.position.y = 4 + f * 26; g.add(ring);
    }
    // arena (piso elíptico)
    const arena = new THREE.Mesh(new THREE.CircleGeometry(1, 48), mat({ color: 0x9c8a66, roughness: 1 }));
    arena.scale.set(a * 0.5, b * 0.5, 1); arena.rotation.x = -Math.PI / 2; arena.position.y = 2.2; arena.receiveShadow = true; g.add(arena);
    return g;
  };

  /* ---- TORRE EIFFEL (300m s/antena; base 125; patamares 57,6/115,7/276) "marrom Eiffel" ---- */
  B.torre_eiffel = function () {
    const g = new THREE.Group();
    const base = 62.5; // meia-largura na base (lado 125)
    const pat = [57.63, 115.73, 276.13, 300];
    const ferro = mat({ color: 0x5a4836, roughness: 0.72, metalness: 0.18, flat: true, envI: 0.3 });
    const ferroEsc = mat({ color: 0x47382a, roughness: 0.75, metalness: 0.2, flat: true, envI: 0.3 });
    // largura (meia) em função da altura: curva exponencial (perna da torre)
    function larg(y) {
      if (y <= pat[0]) return THREE.MathUtils.lerp(base, 24.5, Math.pow(y / pat[0], 0.78));
      if (y <= pat[1]) return THREE.MathUtils.lerp(24.5, 15, (y - pat[0]) / (pat[1] - pat[0]));
      if (y <= pat[2]) return THREE.MathUtils.lerp(15, 5, (y - pat[1]) / (pat[2] - pat[1]));
      return THREE.MathUtils.lerp(5, 2.2, (y - pat[2]) / (pat[3] - pat[2]));
    }
    // 4 montantes (cantos) como colunas de treliça aproximada
    const passosY = 60;
    const montanteGeo = []; // vamos montar com segmentos de box
    for (let c = 0; c < 4; c++) {
      const sx = (c & 1) ? 1 : -1, sz = (c & 2) ? 1 : -1;
      let prevY = 0, prevX = sx * base, prevZ = sz * base;
      for (let s = 1; s <= passosY; s++) {
        const y = (s / passosY) * pat[3];
        const w = larg(y);
        const x = sx * w, z = sz * w;
        // membro do montante
        const dx = x - prevX, dy = y - prevY, dz = z - prevZ;
        const len = Math.hypot(dx, dy, dz);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(1.4, len, 1.4), s < passosY * 0.25 ? ferro : ferroEsc);
        seg.position.set((x + prevX) / 2, (y + prevY) / 2, (z + prevZ) / 2);
        seg.lookAt(new THREE.Vector3(x, y, z)); seg.rotateX(Math.PI / 2);
        seg.castShadow = true; g.add(seg);
        prevY = y; prevX = x; prevZ = z;
      }
    }
    // treliça (cruzetas) entre montantes por faixa
    const faixas = 26;
    for (let s = 0; s < faixas; s++) {
      const y0 = (s / faixas) * pat[2], y1 = ((s + 1) / faixas) * pat[2];
      const w0 = larg(y0), w1 = larg(y1);
      for (const [a0, a1] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) {
        // X de cruzetas em cada face
        const p0 = new THREE.Vector3(a0[0] * w0, y0, a0[1] * w0);
        const p1 = new THREE.Vector3(a1[0] * w1, y1, a1[1] * w1);
        const p2 = new THREE.Vector3(a1[0] * w0, y0, a1[1] * w0);
        const p3 = new THREE.Vector3(a0[0] * w1, y1, a0[1] * w1);
        for (const [pa, pb] of [[p0, p1], [p2, p3]]) {
          const d = new THREE.Vector3().subVectors(pb, pa); const len = d.length();
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, len, 0.7), ferroEsc);
          m.position.copy(pa).add(pb).multiplyScalar(0.5);
          m.lookAt(pb); m.rotateX(Math.PI / 2); g.add(m);
        }
      }
    }
    // patamares (plataformas)
    [[pat[0], 24.5], [pat[1], 15]].forEach(([y, w]) => {
      const pl = new THREE.Mesh(new THREE.BoxGeometry(w * 2 + 6, 2.2, w * 2 + 6), ferro);
      pl.position.y = y; pl.castShadow = true; pl.receiveShadow = true; g.add(pl);
    });
    // arcos decorativos na base (entre as pernas)
    for (let f = 0; f < 4; f++) {
      const arco = new THREE.Mesh(new THREE.TorusGeometry(34, 2.2, 8, 24, Math.PI), ferro);
      arco.position.y = 20; arco.rotation.y = f * Math.PI / 2; arco.position.z = 0;
      g.add(arco);
    }
    // topo (cúpula + antena)
    const topo = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 4.2, 8, 12), ferro);
    topo.position.y = pat[2] + 4; g.add(topo);
    const antena = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 1.0, pat[3] - pat[2] + 24, 10), ferroEsc);
    antena.position.y = pat[2] + (pat[3] - pat[2]) / 2 + 10; g.add(antena);
    return g;
  };

  /* ---- PORTÃO DE BRANDEMBURGO (62,5 larg; 26 alt; 12 colunas dóricas; 5 vãos; quadriga) ---- */
  B.brandemburgo = function () {
    const g = new THREE.Group();
    const Larg = 62.5, Prof = 11, hCol = 13.5, Htotal = 26;
    const arenito = mat({ color: 0xe7dcc2, roughness: 0.88, tex: texturaPedra({ base: '#e7dcc2', manchas: 34, mancha: 'rgba(120,104,70,0.10)', fiadas: 10, blocos: 6, graoAlpha: 12 }), rep: [3, 2] });
    // base
    const base = new THREE.Mesh(new THREE.BoxGeometry(Larg, 1.0, Prof + 2), arenito);
    base.position.y = 0.5; base.receiveShadow = true; g.add(base);
    // 2 fileiras de 6 colunas dóricas
    const col = colunaDorica(hCol, 1.05, 0.9, arenito);
    const nx = 6, stepX = (Larg - 8) / (nx - 1);
    for (const sz of [-1, 1]) {
      for (let i = 0; i < nx; i++) {
        const c = col.clone();
        c.position.set(-(Larg - 8) / 2 + i * stepX, 1.0, sz * (Prof / 2 - 1));
        g.add(c);
      }
    }
    // paredes internas que criam os 5 vãos (entre pares de colunas)
    const yCap = 1.0 + hCol + hCol * 0.075;
    // entablamento
    const ent = new THREE.Mesh(new THREE.BoxGeometry(Larg, 3.2, Prof + 2), arenito);
    ent.position.y = yCap + 1.6; ent.castShadow = true; g.add(ent);
    // ático
    const atico = new THREE.Mesh(new THREE.BoxGeometry(Larg * 0.5, 3.0, Prof + 1), arenito);
    atico.position.y = yCap + 3.2 + 1.5; g.add(atico);
    // paredes laterais (alas)
    for (const sx of [-1, 1]) {
      const ala = new THREE.Mesh(new THREE.BoxGeometry(6, hCol + 2, Prof + 2), arenito);
      ala.position.set(sx * (Larg / 2 - 3), (hCol + 2) / 2 + 1, 0); ala.castShadow = true; g.add(ala);
    }
    // QUADRIGA (carruagem + 4 cavalos + Vitória) — bronze escuro, simplificada
    const bronze = mat({ color: 0x3f4a42, roughness: 0.5, metalness: 0.6 });
    const quad = new THREE.Group();
    const carro = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 2.2), bronze); carro.position.y = 1.4; quad.add(carro);
    for (let i = 0; i < 4; i++) {
      const cav = new THREE.Group();
      const corpo = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.4, 3.2), bronze); corpo.position.y = 2.1; cav.add(corpo);
      const pesc = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.6, 0.9), bronze); pesc.position.set(0, 2.9, 1.7); pesc.rotation.x = 0.5; cav.add(pesc);
      for (const px of [-0.35, 0.35]) for (const pz of [-1.1, 1.1]) {
        const perna = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.1, 0.28), bronze); perna.position.set(px, 1.05, pz); cav.add(perna);
      }
      cav.position.set((i - 1.5) * 1.75, 0, 3.0); quad.add(cav);
    }
    const vit = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 3.2, 10), bronze); vit.position.set(0, 3.0, -0.2); quad.add(vit);
    const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), bronze); cabeca.position.set(0, 4.8, -0.2); quad.add(cabeca);
    quad.scale.setScalar(2.0); quad.position.set(0, yCap + 3.2 + 3.0, 0); quad.rotation.y = 0;
    g.add(quad);
    return g;
  };

  /* ---- TORRE DE BELÉM (torre ~30m, 12×12; baluarte hexagonal; merlões; calcário lioz) ---- */
  B.torre_belem = function () {
    const g = new THREE.Group();
    const lioz = mat({ color: 0xeee7d2, roughness: 0.8, tex: texturaPedra({ base: '#eee7d2', manchas: 36, mancha: 'rgba(130,118,86,0.10)', fiadas: 12, blocos: 5, graoAlpha: 10 }), rep: [2, 3] });
    const T = 12, hAndar = 6.4;
    // torre de 4 andares
    const torre = new THREE.Mesh(new THREE.BoxGeometry(T, hAndar * 4, T), lioz);
    torre.position.y = hAndar * 2; torre.castShadow = true; torre.receiveShadow = true; g.add(torre);
    // cordões entre andares
    for (let a = 1; a < 4; a++) {
      const cord = new THREE.Mesh(new THREE.BoxGeometry(T + 0.5, 0.4, T + 0.5), lioz);
      cord.position.y = a * hAndar; g.add(cord);
    }
    // bartizans (guaritas) nos 4 cantos do topo
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const gu = new THREE.Group();
      const corpo = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 3.0, 12), lioz); corpo.position.y = 1.5; gu.add(corpo);
      const cupula = new THREE.Mesh(new THREE.ConeGeometry(1.35, 2.0, 12), lioz); cupula.position.y = 4.0; gu.add(cupula);
      gu.position.set(sx * T / 2, hAndar * 4 - 3, sz * T / 2); gu.traverse(o => o.isMesh && (o.castShadow = true)); g.add(gu);
    }
    // merlões no topo da torre (estilo manuelino/mourisco)
    const topMer = new THREE.Group();
    [[T, 0, T / 2], [T, 0, -T / 2], [0, T, -(0)]].forEach(() => { });
    for (const [w, rot, pz, px] of [[T, 0, T / 2, 0], [T, 0, -T / 2, 0], [T, Math.PI / 2, 0, T / 2], [T, Math.PI / 2, 0, -T / 2]]) {
      const m = merloes(w, 0.5, 7, 0.4, 1.3, lioz); m.position.set(px, hAndar * 4, pz); m.rotation.y = rot; topMer.add(m);
    }
    g.add(topMer);
    // baluarte hexagonal à frente (+Z), mais baixo
    const bal = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 9, 6), lioz);
    bal.position.set(0, 4.5, T / 2 + 9); bal.castShadow = true; bal.receiveShadow = true; g.add(bal);
    const balMer = merloes(2 * 9 * Math.sin(Math.PI / 6) * 3, 0.5, 18, 0.5, 1.2, lioz);
    // merlões ao redor do hexágono: coloca em anel
    const anel = new THREE.Group();
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const mm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.8), lioz);
      mm.position.set(Math.cos(ang) * 9, 9.4, Math.sin(ang) * 9 + (T / 2 + 9)); mm.lookAt(0, 9.4, (T / 2 + 9)); anel.add(mm);
    }
    g.add(anel);
    // loggia/janela virada ao rio (detalhe)
    const jan = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 0.6), mat({ color: 0xcfc4a6, roughness: 0.9 }));
    jan.position.set(0, hAndar * 3.2, T / 2 + 0.3); g.add(jan);
    return g;
  };

  /* ---- BIG BEN / Elizabeth Tower (96m; base ~12; relógio Ø7 a 55m; neogótico) ---- */
  B.big_ben = function () {
    const g = new THREE.Group();
    const T = 12, Htijolo = 61, dRel = 7;
    const portland = mat({ color: 0xd9cdb0, roughness: 0.85, tex: texturaPedra({ base: '#d9cdb0', manchas: 30, mancha: 'rgba(95,82,55,0.12)', fiadas: 16, blocos: 4, graoAlpha: 10 }), rep: [2, 6] });
    const tijolo = mat({ color: 0xbda98a, roughness: 0.9 });
    // fuste principal (até a base do relógio)
    const fuste = new THREE.Mesh(new THREE.BoxGeometry(T, Htijolo, T), tijolo);
    fuste.position.y = Htijolo / 2; fuste.castShadow = true; fuste.receiveShadow = true; g.add(fuste);
    // faixas/pilastras verticais de pedra nos cantos
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.6, Htijolo, 1.6), portland);
      pil.position.set(sx * (T / 2), Htijolo / 2, sz * (T / 2)); g.add(pil);
    }
    // estágio do relógio (pedra), um pouco mais largo
    const estRel = new THREE.Mesh(new THREE.BoxGeometry(T + 1.6, 11, T + 1.6), portland);
    estRel.position.y = Htijolo + 5.5; estRel.castShadow = true; g.add(estRel);
    // 4 mostradores
    for (let f = 0; f < 4; f++) {
      const ang = f * Math.PI / 2;
      const mostrador = new THREE.Group();
      const disco = new THREE.Mesh(new THREE.CircleGeometry(dRel / 2, 32), mat({ color: 0xf3ead2, roughness: 0.6 }));
      mostrador.add(disco);
      const aro = new THREE.Mesh(new THREE.TorusGeometry(dRel / 2, 0.28, 8, 32), mat({ color: 0x3a3a30, metalness: 0.3, roughness: 0.6 }));
      mostrador.add(aro);
      const pont1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, dRel * 0.42, 0.1), mat({ color: 0x2a2a22 })); pont1.position.y = dRel * 0.17; mostrador.add(pont1);
      const pont2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, dRel * 0.3, 0.1), mat({ color: 0x2a2a22 })); pont2.position.set(dRel * 0.12, 0, 0); pont2.rotation.z = -1.1; mostrador.add(pont2);
      mostrador.position.set(Math.sin(ang) * (T / 2 + 0.9), Htijolo + 5.5, Math.cos(ang) * (T / 2 + 0.9));
      mostrador.rotation.y = ang;
      g.add(mostrador);
    }
    // belfry (campanário) com arcos
    const bel = new THREE.Mesh(new THREE.BoxGeometry(T, 9, T), portland);
    bel.position.y = Htijolo + 11 + 4.5; g.add(bel);
    // pináculos nos cantos do belfry
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4.5, 6), portland);
      pin.position.set(sx * (T / 2), Htijolo + 11 + 9 + 2.2, sz * (T / 2)); pin.castShadow = true; g.add(pin);
    }
    // flecha (spire) verde/dourada
    const spire = new THREE.Mesh(new THREE.ConeGeometry(T * 0.5, 14, 4), mat({ color: 0x5e6b52, roughness: 0.7, metalness: 0.2 }));
    spire.position.y = Htijolo + 20 + 7; spire.rotation.y = Math.PI / 4; spire.castShadow = true; g.add(spire);
    const ouro = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 10), mat({ color: 0xcaa23a, metalness: 0.7, roughness: 0.4 }));
    ouro.position.y = Htijolo + 20 + 14.6; g.add(ouro);
    return g;
  };

  /* ---- MOINHO HOLANDÊS (Kinderdijk): torre cônica de tijolo + 4 velas girando ---- */
  B.moinho_holandes = function () {
    const g = new THREE.Group();
    const Hcorpo = 20, env = 29; // envergadura total das velas
    const tijolo = mat({ color: 0x6f4b3a, roughness: 0.95, tex: texturaPedra({ base: '#6f4b3a', manchas: 40, mancha: 'rgba(40,24,16,0.18)', fiadas: 20, blocos: 10, junta: 'rgba(230,220,200,0.25)', graoAlpha: 14 }), rep: [4, 8] });
    const colmo = mat({ color: 0x9a7b4f, roughness: 1 });
    // corpo cônico
    const corpo = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 8.0, Hcorpo, 24), tijolo);
    corpo.position.y = Hcorpo / 2; corpo.castShadow = true; corpo.receiveShadow = true; g.add(corpo);
    // galeria
    const gal = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.6, 1.2, 24, 1, true), colmo);
    gal.position.y = Hcorpo * 0.42; g.add(gal);
    // capelo (telhado) de colmo
    const cap = new THREE.Mesh(new THREE.ConeGeometry(6.2, 7.5, 24), colmo);
    cap.position.y = Hcorpo + 3.2; cap.castShadow = true; g.add(cap);
    // eixo + cruz de velas (grupo girável)
    const velas = new THREE.Group(); velas.name = 'velas';
    const eixo = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 3, 10), colmo); eixo.rotation.x = Math.PI / 2; velas.add(eixo);
    const madeira = mat({ color: 0x7c5a3a, roughness: 0.9 });
    const tela = mat({ color: 0xe9e4d4, roughness: 0.9, metalness: 0 });
    for (let i = 0; i < 4; i++) {
      const braco = new THREE.Group();
      const haste = new THREE.Mesh(new THREE.BoxGeometry(0.5, env / 2, 0.5), madeira); haste.position.y = env / 4; braco.add(haste);
      // ripas + vela (pano)
      for (let r = 0; r < 6; r++) {
        const rip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.12), madeira); rip.position.set(1.4, 2 + r * (env / 2 - 3) / 6, 0); braco.add(rip);
      }
      const pano = new THREE.Mesh(new THREE.PlaneGeometry(2.3, env / 2 - 3), tela);
      pano.position.set(1.5, env / 4, 0.06); pano.rotation.y = 0; braco.add(pano);
      braco.rotation.z = i * Math.PI / 2; velas.add(braco);
    }
    velas.position.set(0, Hcorpo + 2.5, 6.0); g.add(velas);
    return g;
  };

  /* ---- SAGRADA FAMÍLIA (torres até 172,5m; pedra bege; spires perfuradas) ---- */
  B.sagrada_familia = function () {
    const g = new THREE.Group();
    const pedra = mat({ color: 0xe4d8bd, roughness: 0.9, tex: texturaPedra({ base: '#e4d8bd', manchas: 40, mancha: 'rgba(120,102,66,0.10)', graoAlpha: 12 }), rep: [2, 4] });
    // nave base
    const nave = new THREE.Mesh(new THREE.BoxGeometry(60, 45, 90), pedra);
    nave.position.y = 22.5; nave.castShadow = true; nave.receiveShadow = true; g.add(nave);
    // telhado dentado
    for (let i = 0; i < 12; i++) {
      const p = new THREE.Mesh(new THREE.ConeGeometry(3, 8, 6), pedra);
      p.position.set(-24 + (i % 4) * 16, 45 + 4, -30 + Math.floor(i / 4) * 30); g.add(p);
    }
    // função para uma torre-spire parabólica perfurada
    function spire(h, rBase, cor) {
      const grp = new THREE.Group();
      const seg = 16, pts = [];
      for (let i = 0; i <= seg; i++) { const f = i / seg; const r = rBase * (1 - Math.pow(f, 1.4)) + 0.4; pts.push(new THREE.Vector2(Math.max(0.3, r), f * h)); }
      const corpo = new THREE.Mesh(new THREE.LatheGeometry(pts, 12), pedra); corpo.castShadow = true; grp.add(corpo);
      // pináculo colorido (mosaico de Gaudí)
      const top = new THREE.Mesh(new THREE.IcosahedronGeometry(rBase * 0.5, 0), mat({ color: cor, roughness: 0.5, metalness: 0.1 }));
      top.position.y = h + rBase * 0.3; grp.add(top);
      const cruz = new THREE.Mesh(new THREE.BoxGeometry(0.4, rBase * 1.4, 0.4), mat({ color: cor })); cruz.position.y = h + rBase * 0.9; grp.add(cruz);
      return grp;
    }
    const cores = [0xd9b04a, 0xca5a4a, 0x4a86c9, 0x5aa86a, 0xd9b04a, 0xca5a4a, 0x4a86c9, 0x5aa86a];
    // 4 torres dos evangelistas (fachada Nascimento, +Z) a 135m
    const fx = [[-18, 42], [-6, 42], [6, 42], [18, 42]];
    fx.forEach((p, i) => { const s = spire(135 * 0.62, 6.5, cores[i]); s.position.set(p[0], 45, p[1]); g.add(s); });
    // 4 torres (fachada Paixão, -Z)
    fx.forEach((p, i) => { const s = spire(135 * 0.62, 6.5, cores[i + 4]); s.position.set(p[0], 45, -p[1]); g.add(s); });
    // torre da Virgem (138) e torre de Jesus (172,5) no centro
    const virgem = spire(138 * 0.62, 7.5, 0xdfe4ef); virgem.position.set(0, 45, 14); g.add(virgem);
    const jesus = spire(172.5 * 0.62, 11, 0xf0e6c4); jesus.position.set(0, 45, 0); g.add(jesus);
    const estrela = new THREE.Mesh(new THREE.IcosahedronGeometry(4, 0), mat({ color: 0xf2e9c0, metalness: 0.3, roughness: 0.4 }));
    estrela.position.set(0, 45 + 172.5 * 0.62 + 6, 0); g.add(estrela);
    return g;
  };

  /* ---- TORRE DE PISA (campanário cilíndrico ~56m, 8 andares, mármore; inclina ~4°) ---- */
  B.torre_pisa = function () {
    const g = new THREE.Group();
    const marmore = mat({ color: 0xeee8d8, roughness: 0.7, tex: texturaPedra({ base: '#eee8d8', veios: 'rgba(150,140,110,0.35)', manchas: 22, graoAlpha: 10, fiadas: 6 }), rep: [3, 2] });
    const R = 7.7;            // raio externo
    const hBase = 11.0;       // térreo (arcada cega) mais alto
    const hLog = 6.0;         // cada galeria aberta
    const nLog = 6;           // 6 galerias
    // térreo: tambor + pilastras cegas
    const base = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.03, hBase, 48), marmore);
    base.position.y = hBase / 2; g.add(base);
    const nP = 15;
    for (let i = 0; i < nP; i++) { const a = (i / nP) * Math.PI * 2; const pil = new THREE.Mesh(new THREE.BoxGeometry(0.5, hBase * 0.78, 0.9), marmore); pil.position.set(Math.cos(a) * (R + 0.08), hBase * 0.46, Math.sin(a) * (R + 0.08)); pil.rotation.y = -a; g.add(pil); }
    let y = hBase;
    for (let L = 0; L < nLog; L++) {
      const piso = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.6, 48), marmore); piso.position.y = y + 0.3; g.add(piso);
      const parede = new THREE.Mesh(new THREE.CylinderGeometry(R - 1.7, R - 1.7, hLog, 40), marmore); parede.position.y = y + hLog / 2; g.add(parede);
      const nC = 18;
      for (let i = 0; i < nC; i++) { const a = (i / nC) * Math.PI * 2; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.3, hLog * 0.74, 10), marmore); c.position.set(Math.cos(a) * (R - 0.5), y + 0.6 + hLog * 0.37, Math.sin(a) * (R - 0.5)); g.add(c); }
      y += hLog;
    }
    // campanário (menor) no topo
    const tp = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.6, 48), marmore); tp.position.y = y + 0.3; g.add(tp);
    const camp = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.72, R * 0.72, hLog * 0.95, 40), marmore); camp.position.y = y + hLog * 0.47; g.add(camp);
    const nC2 = 12;
    for (let i = 0; i < nC2; i++) { const a = (i / nC2) * Math.PI * 2; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, hLog * 0.6, 10), marmore); c.position.set(Math.cos(a) * (R * 0.72 - 0.4), y + 0.6 + hLog * 0.32, Math.sin(a) * (R * 0.72 - 0.4)); g.add(c); }
    y += hLog;
    const tampa = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.64, R * 0.72, 0.6, 40), marmore); tampa.position.y = y + 0.3; g.add(tampa);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    // INCLINAÇÃO REAL ~4°: pende em torno do eixo X (tomba no eixo Z do modelo)
    const tilt = new THREE.Group(); tilt.add(g); tilt.rotation.x = 4 * Math.PI / 180;
    return tilt;
  };

  /* =================== ENQUADRAMENTO / ORIENTAÇÃO =================== */
  // zoom/pitch/bearing pensados por tamanho do monumento; orient = giro do modelo (graus)
  const VIEW = {
    partenon:       { zoom: 17.3, pitch: 60, bearing: -40, orient: 25,  raio: 220, escondeAlt: 22 },
    coliseu:        { zoom: 16.4, pitch: 58, bearing: -30, orient: 0,   raio: 150, escondeAlt: 38 },
    torre_eiffel:   { zoom: 15.3, pitch: 64, bearing: -35, orient: 45,  raio: 120, escondeAlt: 55 },
    brandemburgo:   { zoom: 17.4, pitch: 58, bearing: -90, orient: 90,  raio: 90,  escondeAlt: 22 },
    torre_belem:    { zoom: 17.4, pitch: 60, bearing: 120, orient: 200, raio: 95,  escondeAlt: 35 },
    big_ben:        { zoom: 17.1, pitch: 60, bearing: 40,  orient: 20,  raio: 120, escondeAlt: 40 },
    moinho_holandes:{ zoom: 17.8, pitch: 62, bearing: -25, orient: 0,   raio: 130, escondeAlt: 25 },
    sagrada_familia:{ zoom: 15.9, pitch: 60, bearing: -35, orient: 0,   raio: 150, escondeAlt: 45 },
    torre_pisa:     { zoom: 17.7, pitch: 58, bearing: -35, orient: 0,   raio: 100, escondeAlt: 30 }
  };

  return {
    suportado(id) { return !!B[id]; },
    construir(id) { try { return B[id] ? B[id]() : null; } catch (e) { console.warn('monumento falhou', id, e); return null; } },
    view(id) { return VIEW[id] || null; },
    animar(id, grupo, t) {
      if (!grupo) return;
      if (id === 'moinho_holandes') {
        const v = grupo.getObjectByName('velas'); if (v) v.rotation.z = t * 0.5;
      }
    }
  };
})();
