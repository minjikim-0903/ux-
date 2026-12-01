// 갓생스쿱 베이커리 3D 장면 (홈 히어로).
// 프로토타입(bakery-hero-v7.html)의 three.js 코드를 거의 그대로 옮긴 파일이에요. 장면을 고칠 때는 여기만 보면 돼요.
// 사이트와 이어지는 부분만 바뀌었어요:
//   - 오늘의 쿠키 = 실제 최신 글 (opts.post). 글이 없으면 "곧 나와요" 안내 후 구독으로 안내해요.
//   - 상단 숫자는 서버에서 받은 실제 값이에요. 장면 속 손님(NPC)은 숫자에 더하지 않아요.
//   - 화면 밖이거나 탭이 숨겨지면 멈추고, 페이지를 떠나면 모두 정리해요.
import * as THREE from "three";

/**
 * @param {HTMLElement} hero  data-bh 속성이 달린 요소들을 담은 히어로 영역
 * @param {{
 *   brand: string,
 *   post: null | { title: string, date: string, issue: string, readTime: string, paragraphs: string[], url: string },
 *   admin: { name: string, title: string, bio: string, links: { label: string, url: string }[] },
 *   seen: boolean,
 *   onSeen: () => void,
 * }} opts
 * @returns {() => void} 정리 함수
 */
export function mountBakery(hero, opts) {
  const $ = (k) => hero.querySelector(`[data-bh="${k}"]`);
  const created = []; // 정리할 때 지울 DOM
  const TODAY_POST = opts.post;
  const ADMIN = opts.admin;
  const small = hero.clientWidth < 760;

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.setAttribute("aria-hidden", "true");
  hero.prepend(renderer.domElement);
  created.push(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#f6efe6");

  // ---------- camera ----------
  const VIEW = 11.6;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const camBase = new THREE.Vector3(10.8, 9, 10.2);
  const target = new THREE.Vector3(0.8, 0.6, -0.7);
  function resize() {
    const w = hero.clientWidth, h = hero.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    const a = w / h;
    const v = a < 1 ? VIEW * 1.6 : a > 1.2 ? VIEW * 1.12 : VIEW;
    camera.left = -v * a / 2; camera.right = v * a / 2;
    camera.top = v / 2; camera.bottom = -v / 2;
    // 소개 글과 겹치지 않게: 세로 화면은 소개 글 아래 남은 칸 가운데로, 가로 화면은 살짝 오른쪽 아래로.
    const copy = hero.querySelector(".copy");
    const hud = hero.querySelector(".hud");
    let dy = -h * 0.08;
    if (a <= 1.2 && copy) {
      const copyBottom = copy.offsetTop + copy.offsetHeight;
      const hudTop = hud && hud.offsetTop > copyBottom ? hud.offsetTop : h;
      dy = -((copyBottom + hudTop) / 2 - h / 2) - 24; // 말풍선이 소개 글에 닿지 않게 조금 더 아래로
    }
    camera.setViewOffset(w, h, a > 1.2 ? (w > 1100 ? -w * 0.075 : -w * 0.17) : 0, dy, w, h);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(hero);
  resize();

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight("#fff6ea", "#c99a6b", 1.1));
  const sun = new THREE.DirectionalLight("#fff1dc", 2.0);
  sun.position.set(6, 10, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
  sun.shadow.bias = -0.0005;
  sun.shadow.radius = 4;
  scene.add(sun);

  // ---------- helpers ----------
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o });
  function mesh(geo, m, x = 0, y = 0, z = 0, parent = scene) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = true; o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const V = (x, z) => new THREE.Vector3(x, 0, z);
  function canvasTex(w, h, draw) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  function textPlane(text, w, h, { bg = "#3b2a20", fg = "#fff6ea", font = "bold 64px 'Pretendard Variable', Pretendard, sans-serif" } = {}) {
    const tex = canvasTex(512, Math.round(512 * h / w), (g, W, H) => {
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.fillStyle = fg; g.font = font; g.textAlign = "center"; g.textBaseline = "middle";
    // 글자가 판보다 길면(한글 이름 등) 들어갈 때까지 줄여요.
    let size = parseInt(font.match(/(\d+)px/)?.[1] ?? "64", 10);
    while (size > 20 && g.measureText(text).width > W * 0.9) { size -= 4; g.font = font.replace(/\d+px/, size + "px"); }
      g.fillText(text, W / 2, H / 2 + 4);
    });
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  }

  // =====================================================================
  // 공간 구성: 왼쪽 = 주방(x -4 ~ 0.6), 오른쪽 = 매장(x 0.6 ~ 5.6), 경계 = 통유리 벽
  // =====================================================================
  const Z0 = -3, Z1 = 1.6, ZC = (Z0 + Z1) / 2, DEPTH = Z1 - Z0;
  const GX = 0.6;
  const WALL_H = 3.2;

  const kTex = canvasTex(128, 128, (g) => {
    g.fillStyle = "#f2c98e"; g.fillRect(0, 0, 128, 128);
    g.fillStyle = "#ebbb7a"; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
  });
  kTex.wrapS = kTex.wrapT = THREE.RepeatWrapping; kTex.repeat.set(2.3, 2.3);
  const sTex = canvasTex(256, 256, (g) => {
    const cols = ["#e9cfa8", "#e3c59b", "#eed6b2", "#e6caa1"];
    for (let i = 0; i < 8; i++) { g.fillStyle = cols[i % 4]; g.fillRect(0, i * 32, 256, 32); g.fillStyle = "rgba(120,80,40,.15)"; g.fillRect(0, i * 32, 256, 2); g.fillRect((i * 97) % 256, i * 32, 2, 32); }
  });
  sTex.wrapS = sTex.wrapT = THREE.RepeatWrapping; sTex.repeat.set(2, 2);
  mesh(box(4.6, 0.2, DEPTH), new THREE.MeshStandardMaterial({ map: kTex, roughness: 0.9 }), -1.7, -0.1, ZC).castShadow = false;
  mesh(box(5.0, 0.2, DEPTH), new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.85 }), 3.1, -0.1, ZC).castShadow = false;

  // 주방 벽
  const kWall = mat("#fbf1e4"), stripeM = mat("#e07a55");
  mesh(box(4.6, WALL_H, 0.2), kWall, -1.7, WALL_H / 2, Z0 - 0.1);
  mesh(box(0.2, WALL_H, DEPTH + 0.2), kWall, -4.1, WALL_H / 2, ZC - 0.1);
  mesh(box(4.6, 0.22, 0.05), stripeM, -1.7, 2.5, Z0 + 0.03);
  mesh(box(0.05, 0.22, DEPTH + 0.2), stripeM, -3.98, 2.5, ZC - 0.1);
  mesh(box(1.4, 0.9, 0.06), mat("#bfe3f2", { emissive: "#bfe3f2", emissiveIntensity: 0.35 }), -0.7, 1.75, Z0 + 0.02);
  mesh(box(1.52, 0.08, 0.1), mat("#9a6a45"), -0.7, 1.27, Z0 + 0.05);
  mesh(box(0.06, 0.9, 0.08), mat("#ffffff"), -0.7, 1.75, Z0 + 0.06);

  // 매장 벽 (뒤쪽 벽에 출입문 구멍)
  const sWall = mat("#eaf0e4"), sStripe = mat("#8fb38a");
  const DOOR_X0 = 4.6, DOOR_W = 0.9, DOOR_H = 2.2;
  mesh(box(DOOR_X0 - GX, WALL_H, 0.2), sWall, (GX + DOOR_X0) / 2, WALL_H / 2, Z0 - 0.1);
  mesh(box(5.6 - (DOOR_X0 + DOOR_W), WALL_H, 0.2), sWall, (DOOR_X0 + DOOR_W + 5.6) / 2, WALL_H / 2, Z0 - 0.1);
  mesh(box(DOOR_W, WALL_H - DOOR_H, 0.2), sWall, DOOR_X0 + DOOR_W / 2, DOOR_H + (WALL_H - DOOR_H) / 2, Z0 - 0.1);
  mesh(box(DOOR_X0 - GX, 0.22, 0.05), sStripe, (GX + DOOR_X0) / 2, 2.5, Z0 + 0.03);
  const frameM = mat("#7a4e33");
  mesh(box(0.08, DOOR_H, 0.26), frameM, DOOR_X0 - 0.04, DOOR_H / 2, Z0 - 0.1);
  mesh(box(0.08, DOOR_H, 0.26), frameM, DOOR_X0 + DOOR_W + 0.04, DOOR_H / 2, Z0 - 0.1);
  mesh(box(DOOR_W + 0.16, 0.08, 0.26), frameM, DOOR_X0 + DOOR_W / 2, DOOR_H + 0.04, Z0 - 0.1);
  mesh(box(DOOR_W, DOOR_H, 0.02), mat("#cfe9f5", { emissive: "#cfe9f5", emissiveIntensity: 0.4 }), DOOR_X0 + DOOR_W / 2, DOOR_H / 2, Z0 - 0.22);
  const sign = textPlane(`${opts.brand.toUpperCase()} BAKERY`, 2.0, 0.42, { bg: "#3b2a20", fg: "#fff6ea", font: "bold 70px 'Pretendard Variable', Pretendard, sans-serif" });
  sign.position.set(2.0, 1.85, Z0 + 0.05); scene.add(sign);
  const menu = textPlane("MENU", 0.9, 0.6, { bg: "#2f3a2e", fg: "#eaf0e4", font: "bold 90px 'Pretendard Variable', Pretendard, sans-serif" });
  menu.position.set(3.95, 1.9, Z0 + 0.05); scene.add(menu);
  const openSign = textPlane("OPEN", 0.42, 0.18, { bg: "#e07a55", fg: "#fff", font: "bold 110px 'Pretendard Variable', Pretendard, sans-serif" });

  // ---------- 통유리 벽 ----------
  const glassM = new THREE.MeshStandardMaterial({ color: "#cfe8f5", transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });
  const glareM = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.35, depthWrite: false });
  const mullM = mat("#5b4636", { roughness: 0.5 });
  const GD_Z0 = -2.7, GD_Z1 = -1.8;
  function glassPanel(z0, z1, y0, y1) {
    const g = mesh(box(0.03, y1 - y0, z1 - z0), glassM, GX, (y0 + y1) / 2, (z0 + z1) / 2); g.castShadow = false; g.receiveShadow = false;
  }
  glassPanel(GD_Z1, Z1, 0.12, WALL_H - 0.05);
  glassPanel(Z0, GD_Z0, 0.12, WALL_H - 0.05);
  glassPanel(GD_Z0, GD_Z1, 2.35, WALL_H - 0.05);
  for (const z of [Z0, GD_Z0, GD_Z1, -0.6, 0.5, Z1]) mesh(box(0.07, WALL_H, 0.07), mullM, GX, WALL_H / 2, z);
  mesh(box(0.09, 0.09, DEPTH), mullM, GX, WALL_H - 0.04, ZC);
  mesh(box(0.07, 0.07, GD_Z1 - GD_Z0), mullM, GX, 2.33, (GD_Z0 + GD_Z1) / 2);
  mesh(box(0.12, 0.12, Z1 - GD_Z1), mullM, GX, 0.06, (GD_Z1 + Z1) / 2);
  mesh(box(0.12, 0.12, GD_Z0 - Z0), mullM, GX, 0.06, (Z0 + GD_Z0) / 2);
  for (const [z, h] of [[-1.2, 1.4], [0.05, 1.0], [1.05, 1.6]]) {
    const s = mesh(box(0.005, h, 0.06), glareM, GX + 0.03, 1.7, z); s.rotation.x = 0.5; s.castShadow = false;
    const s2 = mesh(box(0.005, h * 0.6, 0.03), glareM, GX + 0.03, 1.6, z + 0.12); s2.rotation.x = 0.5; s2.castShadow = false;
  }
  const kSign = textPlane("OPEN KITCHEN", 1.0, 0.2, { bg: "#ffffff", fg: "#3b2a20", font: "bold 62px 'Pretendard Variable', Pretendard, sans-serif" });
  kSign.position.set(GX + 0.03, 2.75, -0.05); kSign.rotation.y = Math.PI / 2; kSign.material.transparent = true; kSign.material.opacity = 0.85; scene.add(kSign);

  // 유리문 (주방 <-> 매장)
  const glassDoor = new THREE.Group(); glassDoor.position.set(GX, 0, GD_Z0); scene.add(glassDoor);
  {
    const w = GD_Z1 - GD_Z0;
    const gl = mesh(box(0.03, 2.2, w - 0.08), glassM, 0, 1.15, w / 2, glassDoor); gl.castShadow = false;
    mesh(box(0.06, 2.25, 0.05), mullM, 0, 1.13, 0.03, glassDoor);
    mesh(box(0.06, 2.25, 0.05), mullM, 0, 1.13, w - 0.03, glassDoor);
    mesh(box(0.06, 0.06, w), mullM, 0, 2.25, w / 2, glassDoor);
    mesh(box(0.06, 0.08, w), mullM, 0, 0.04, w / 2, glassDoor);
    mesh(box(0.05, 0.35, 0.04), mat("#d9b46a", { metalness: 0.6, roughness: 0.3 }), 0.06, 1.1, w - 0.15, glassDoor);
    const st = textPlane("STAFF ONLY", 0.5, 0.12, { bg: "#ffffff", fg: "#5b4636", font: "bold 60px 'Pretendard Variable', Pretendard, sans-serif" });
    st.position.set(0.035, 1.6, w / 2); st.rotation.y = Math.PI / 2; glassDoor.add(st);
  }
  // 매장 출입문
  const shopDoor = new THREE.Group(); shopDoor.position.set(DOOR_X0, 0, Z0); scene.add(shopDoor);
  {
    mesh(box(DOOR_W - 0.02, DOOR_H - 0.04, 0.06), mat("#a8693f"), DOOR_W / 2, DOOR_H / 2, 0, shopDoor);
    const win = mesh(box(0.42, 0.6, 0.07), glassM, DOOR_W / 2, 1.5, 0, shopDoor); win.castShadow = false;
    mesh(new THREE.SphereGeometry(0.04, 10, 8), mat("#d9b46a", { metalness: 0.6, roughness: 0.3 }), DOOR_W - 0.12, 1.05, 0.06, shopDoor);
    openSign.position.set(DOOR_W / 2, 1.05, 0.04); shopDoor.add(openSign);
  }

  // ---------- 주방 소품 ----------
  const oven = new THREE.Group(); oven.position.set(-2.6, 0, -2.35); scene.add(oven);
  mesh(box(1.7, 1.9, 1.2), mat("#b5563a"), 0, 0.95, 0, oven);
  mesh(box(1.8, 0.15, 1.3), mat("#8d3f2a"), 0, 1.95, 0, oven);
  mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.8, 16), mat("#6b3a2a"), 0.4, 2.4, -0.2, oven);
  mesh(box(0.8, 0.6, 0.06), mat("#5a2d1f"), 0, 1.05, 0.6, oven);
  const ovenWin = mesh(box(0.6, 0.42, 0.04), mat("#ffb347", { emissive: "#ff8a2a", emissiveIntensity: 1.6 }), 0, 1.05, 0.63, oven);
  mesh(box(0.7, 0.06, 0.06), mat("#eee"), 0, 0.68, 0.66, oven);
  const ovenLight = new THREE.PointLight("#ff9a40", 6, 4, 2);
  ovenLight.position.set(0, 1.0, 1.1); oven.add(ovenLight);

  const table = new THREE.Group(); table.position.set(-1.3, 0, 0.4); scene.add(table);
  const wood = mat("#a8693f");
  mesh(box(2.2, 0.1, 1.0), mat("#c98b57"), 0, 0.88, 0, table);
  for (const [x, z] of [[-1, -0.42], [1, -0.42], [-1, 0.42], [1, 0.42]]) mesh(box(0.08, 0.84, 0.08), wood, x, 0.42, z, table);
  mesh(box(2.0, 0.05, 0.85), wood, 0, 0.25, 0, table);
  const flour = mesh(new THREE.CircleGeometry(0.45, 24), mat("#fffdf6", { roughness: 1 }), 0, 0.935, -0.2, table);
  flour.rotation.x = -Math.PI / 2; flour.castShadow = false;
  const doughM = mat("#f6dfb5", { roughness: 0.6 });
  const dough = mesh(new THREE.SphereGeometry(0.26, 24, 16), doughM, 0, 1.0, -0.2, table);
  const pin = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 12), mat("#d9a76f"), 0.75, 0.98, 0.15, table);
  pin.rotation.z = Math.PI / 2; pin.rotation.y = 0.4;
  mesh(new THREE.CylinderGeometry(0.2, 0.13, 0.18, 20), mat("#7fb7c9"), -0.75, 1.02, 0.1, table);
  mesh(new THREE.SphereGeometry(0.15, 16, 12), mat("#ffffff"), -0.75, 1.08, 0.1, table).scale.y = 0.45;
  for (let i = 0; i < 3; i++) mesh(new THREE.SphereGeometry(0.09, 14, 10), doughM, 0.45 + i * 0.2, 0.97, -0.25, table).scale.y = 0.7;

  // ---------- 빵 ----------
  const breadM = mat("#d9913f", { roughness: 0.55 });
  const breadDark = mat("#b8722c", { roughness: 0.55 });
  const icingM = mat("#f4a6c0", { roughness: 0.4 });
  function makeBread(type, parent) {
    const g = new THREE.Group(); parent.add(g);
    if (type === 0) { mesh(new THREE.SphereGeometry(0.14, 16, 12), breadM, 0, 0.08, 0, g).scale.set(1, 0.7, 1); }
    else if (type === 1) { const m = mesh(new THREE.TorusGeometry(0.11, 0.06, 10, 18, Math.PI * 1.3), breadDark, 0, 0.07, 0, g); m.rotation.x = -Math.PI / 2; m.rotation.z = -0.6; }
    else if (type === 2) { const m = mesh(new THREE.CapsuleGeometry(0.06, 0.28, 6, 12), breadM, 0, 0.07, 0, g); m.rotation.z = Math.PI / 2; m.rotation.y = 0.3; }
    else {
      const d = mesh(new THREE.TorusGeometry(0.1, 0.05, 10, 20), breadM, 0, 0.05, 0, g); d.rotation.x = -Math.PI / 2;
      const ic = mesh(new THREE.TorusGeometry(0.1, 0.04, 8, 20), icingM, 0, 0.075, 0, g); ic.rotation.x = -Math.PI / 2; ic.scale.z = 0.6;
    }
    g.userData.type = type;
    return g;
  }
  function makeRack(parent, slots, s = 1) {
    const arr = [];
    return {
      arr, slots,
      add(type, instant = false) {
        if (arr.length >= slots.length) return false;
        const b = makeBread(type ?? arr.length % 4, parent);
        b.position.copy(slots[arr.length]);
        b.userData.pop = instant ? 1 : 0; b.userData.s = s;
        b.scale.setScalar(instant ? s : 0.01);
        arr.push(b);
        return true;
      },
      shift(n) { const out = arr.splice(0, n); out.forEach((b) => parent.remove(b)); arr.forEach((b, i) => b.position.copy(slots[i])); return out.length; },
    };
  }

  const shelf = new THREE.Group(); shelf.position.set(-3.65, 0, 0.55); shelf.rotation.y = Math.PI / 2; scene.add(shelf);
  const shelfWood = mat("#9a6a45");
  for (const [x, z] of [[-0.8, -0.25], [0.8, -0.25], [-0.8, 0.25], [0.8, 0.25]]) mesh(box(0.07, 1.9, 0.07), shelfWood, x, 0.95, z, shelf);
  const tiers = [0.35, 0.95, 1.55];
  for (const y of tiers) mesh(box(1.7, 0.06, 0.6), mat("#c08a5a"), 0, y, 0, shelf);
  const shelfSlots = [];
  tiers.forEach((y) => { for (let i = 0; i < 4; i++) shelfSlots.push(new THREE.Vector3(-0.6 + i * 0.4, y + 0.03, 0.05)); });
  const shelfRack = makeRack(shelf, shelfSlots);

  // ---------- 매장 소품 ----------
  const cream = mat("#f4e3cf"), top = mat("#c98b57");
  const display = new THREE.Group(); display.position.set(2.0, 0, -1.9); scene.add(display);
  mesh(box(2.2, 0.75, 0.8), cream, 0, 0.375, 0, display);
  mesh(box(2.24, 0.06, 0.84), top, 0, 0.78, 0, display);
  mesh(box(2.2, 0.1, 0.02), sStripe, 0, 0.55, 0.41, display);
  mesh(box(2.2, 0.26, 0.38), cream, 0, 0.94, -0.2, display);
  mesh(box(2.24, 0.04, 0.42), top, 0, 1.09, -0.2, display);
  const trayM = mat("#b98552");
  for (let i = 0; i < 5; i++) {
    mesh(box(0.36, 0.03, 0.3), trayM, -0.84 + i * 0.42, 0.82, 0.2, display);
    mesh(box(0.36, 0.03, 0.3), trayM, -0.84 + i * 0.42, 1.12, -0.2, display);
  }
  const sneeze = mesh(box(2.2, 0.3, 0.02), glassM, 0, 0.96, 0.41, display); sneeze.castShadow = false;
  const metal = mat("#c9b8a6", { metalness: 0.5, roughness: 0.35 });
  mesh(box(2.2, 0.02, 0.03), metal, 0, 1.11, 0.41, display);
  for (let i = 0; i < 5; i++) mesh(box(0.16, 0.08, 0.01), mat("#ffffff"), -0.84 + i * 0.42, 0.86, 0.43, display);
  const dispSlots = [];
  [[0.84, 0.2], [1.14, -0.2]].forEach(([y, z]) => { for (let i = 0; i < 5; i++) dispSlots.push(new THREE.Vector3(-0.84 + i * 0.42, y, z)); });
  const dispRack = makeRack(display, dispSlots, 1.35);

  const counter = new THREE.Group(); counter.position.set(3.95, 0, -1.9); scene.add(counter);
  mesh(box(1.3, 0.95, 0.8), cream, 0, 0.475, 0, counter);
  mesh(box(1.34, 0.06, 0.84), top, 0, 0.98, 0, counter);
  mesh(box(1.3, 0.1, 0.02), sStripe, 0, 0.7, 0.41, counter);
  mesh(box(0.5, 0.2, 0.38), mat("#3b2a20"), 0.2, 1.11, -0.05, counter);
  const screenM = mat("#9be3b0", { emissive: "#6fd39a", emissiveIntensity: 0.5 });
  const scr = mesh(box(0.34, 0.22, 0.03), screenM, 0.2, 1.36, 0.02, counter); scr.rotation.x = -0.35;
  mesh(box(0.04, 0.16, 0.04), mat("#3b2a20"), 0.2, 1.25, 0.0, counter);
  for (let i = 0; i < 6; i++) { const s = mesh(box(0.3, 0.012, 0.22), mat(i === 5 ? "#e07a55" : "#ffffff", { roughness: 0.9 }), -0.4, 1.02 + i * 0.014, 0.05, counter); s.rotation.y = (i % 2 ? 0.06 : -0.05); }
  const jarM = new THREE.MeshStandardMaterial({ color: "#dff3ff", transparent: true, opacity: 0.35, roughness: 0.1, depthWrite: false });
  const jar = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.26, 20), jarM, -0.05, 1.14, 0.22, counter); jar.castShadow = false;
  mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 20), mat("#c7714c"), -0.05, 1.29, 0.22, counter);
  for (let i = 0; i < 4; i++) mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 16), mat("#c98b4a"), -0.05, 1.04 + i * 0.045, 0.22, counter).rotation.z = (i % 2 ? 0.2 : -0.15);

  // 읽는 자리(카페 테이블 2개, 좌석 4개)
  const seats = [];
  function addCafe(x, z) {
    const cafe = new THREE.Group(); cafe.position.set(x, 0, z); scene.add(cafe);
    mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 24), mat("#ffffff"), 0, 0.75, 0, cafe);
    mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 10), mat("#3b2a20"), 0, 0.37, 0, cafe);
    mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 18), mat("#3b2a20"), 0, 0.015, 0, cafe);
    for (const [cx, cz] of [[-0.62, 0.1], [0.62, -0.1]]) {
      mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 18), mat("#8fb38a"), cx, 0.46, cz, cafe);
      mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.44, 8), mat("#3b2a20"), cx, 0.22, cz, cafe);
      const pos = V(x + cx, z + cz);
      const out = new THREE.Vector3(cx, 0, cz).normalize().multiplyScalar(0.5);
      seats.push({ pos, approach: pos.clone().add(out), ang: Math.atan2(-cx, -cz), taken: null });
    }
    mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.1, 12), mat("#ffffff"), 0.1, 0.83, 0.05, cafe);
  }
  addCafe(2.2, 0.6);
  addCafe(4.0, 0.8);
  const pot = new THREE.Group(); pot.position.set(5.25, 0, 1.3); scene.add(pot);
  mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.4, 16), mat("#c7714c"), 0, 0.2, 0, pot);
  for (const [x, y, z, r] of [[0, 0.65, 0, 0.3], [0.15, 0.85, 0.05, 0.22], [-0.12, 0.8, -0.08, 0.2]]) mesh(new THREE.SphereGeometry(r, 14, 10), mat("#6fa36b"), x, y, z, pot);

  for (let i = 0; i < 5; i++) shelfRack.add(i % 4, true);
  for (let i = 0; i < 4; i++) dispRack.add(i % 4, true);

  // ---------- 사람 ----------
  const skin = mat("#f2c9a0"), black = mat("#2b211c"), blush = mat("#f3a29a");
  function makePerson({ apron = null, hat = true, shirt = "#fbfaf7", hair = null, pantsC = "#4a3b33" }) {
    const shirtM = mat(shirt), pantsM = mat(pantsC);
    const root = new THREE.Group();
    const hip = new THREE.Group(); hip.position.y = 0.55; root.add(hip);
    const legs = [-0.11, 0.11].map((x) => {
      const p = new THREE.Group(); p.position.set(x, 0.55, 0); root.add(p);
      mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.55, 12), pantsM, 0, -0.275, 0, p);
      mesh(box(0.14, 0.08, 0.22), black, 0, -0.53, 0.04, p);
      return p;
    });
    const upper = new THREE.Group(); hip.add(upper);
    mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.7, 20), shirtM, 0, 0.35, 0, upper);
    if (apron) mesh(box(0.34, 0.5, 0.03), mat(apron), 0, 0.28, 0.285, upper).rotation.x = -0.04;
    mesh(new THREE.SphereGeometry(0.24, 24, 18), skin, 0, 0.92, 0, upper);
    for (const x of [-0.08, 0.08]) {
      mesh(new THREE.SphereGeometry(0.03, 10, 8), black, x, 0.95, 0.22, upper);
      mesh(new THREE.SphereGeometry(0.035, 10, 8), blush, x * 1.6, 0.87, 0.19, upper).scale.z = 0.4;
    }
    if (hat) {
      mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.22, 20), mat("#fbfaf7"), 0, 1.2, 0, upper);
      mesh(new THREE.SphereGeometry(0.26, 20, 14), mat("#fbfaf7"), 0, 1.36, 0, upper).scale.y = 0.7;
    }
    if (hair) mesh(new THREE.SphereGeometry(0.255, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(hair), 0, 0.93, -0.02, upper).rotation.x = -0.25;
    const arms = [-0.33, 0.33].map((x) => {
      const p = new THREE.Group(); p.position.set(x, 0.63, 0); upper.add(p);
      mesh(new THREE.CapsuleGeometry(0.07, 0.34, 6, 12), shirtM, 0, -0.22, 0, p);
      mesh(new THREE.SphereGeometry(0.08, 12, 10), skin, 0, -0.46, 0, p);
      return p;
    });
    scene.add(root);
    return { root, upper, arms, legs };
  }
  function makeLabel(cls, html) { const el = document.createElement("div"); el.className = "label " + cls; el.innerHTML = html; hero.appendChild(el); created.push(el); return el; }
  function turnTo(obj, ang, k = 0.2) { let d = ang - obj.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); obj.rotation.y += d * k; }
  function along(pts, dist) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = a.distanceTo(b);
      if (dist <= L || i === pts.length - 2) return { pos: a.clone().lerp(b, Math.min(1, dist / L)), ang: Math.atan2(b.x - a.x, b.z - a.z), done: i === pts.length - 2 && dist >= L };
      dist -= L;
    }
  }
  function walkStep(p, pts, t, speed) {
    const r = along(pts, t * speed);
    p.root.position.copy(r.pos);
    turnTo(p.root, r.ang, 0.25);
    const s = Math.sin(t * 10);
    p.legs[0].rotation.x = 0.5 * s; p.legs[1].rotation.x = -0.5 * s;
    p.root.position.y = Math.abs(s) * 0.04;
    return r.done;
  }
  function standStill(p) { p.legs.forEach((l) => l.rotation.x *= 0.8); p.root.position.y = 0; }

  // ---------- 에이전트 ----------
  const agents = [
    { name: "도우", role: "반죽 에이전트", color: "#e07a55", status: "반죽 치대는 중", desc: "재료(자료)를 모아 반죽해요. 글의 뼈대를 만드는 담당이에요.", workLabel: "오늘 반죽", unit: "번" },
    { name: "크러스트", role: "오븐 에이전트", color: "#f2b34a", status: "굽는 중", desc: "반죽을 구워 초안을 완성해요. 불 조절이 특기예요.", workLabel: "오늘 구운 판", unit: "판" },
    { name: "바게트", role: "진열 에이전트", color: "#6aa0c9", status: "빵 꺼내는 중", desc: "다 구운 글을 유리문 너머 매장 진열대로 옮겨요.", workLabel: "오늘 진열", unit: "번" },
    { name: ADMIN.name, role: "관리자", admin: true, color: "#c98bc4", status: "독자 기다리는 중", workLabel: "오늘 건넨 쿠키·뉴스레터", unit: "개" },
  ];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  agents.forEach((a) => {
    a.done = 0;
    a.p = makePerson(a.admin ? { apron: a.color, hat: false, hair: "#3b2a20" } : { apron: a.color });
    a.p.root.traverse((o) => { if (o.isMesh) o.userData.agent = a; });
    a.label = makeLabel("", `<span class="dot" style="background:${a.color}"></span><span class="name">${esc(a.name)}</span>${a.admin ? '<span class="tag">관리자</span>' : ""}<span class="st"></span>`);
    a.labelSt = a.label.querySelector(".st");
  });
  const [A, B, C, D] = agents;
  A.p.root.position.set(-1.3, 0, -0.45);
  B.p.root.position.set(-3.45, 0, -1.45); B.p.root.rotation.y = Math.PI * 0.78;
  D.p.root.position.set(3.95, 0, -2.6);
  const peel = new THREE.Group(); B.p.arms[1].add(peel); peel.position.set(0, -0.46, 0);
  mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8), mat("#c98b57"), 0, -0.1, 0.35, peel).rotation.x = Math.PI / 2 - 0.2;
  mesh(box(0.32, 0.02, 0.3), mat("#d9a76f"), 0, -0.18, 0.85, peel);
  const tray = new THREE.Group(); C.p.upper.add(tray); tray.position.set(0, 0.32, 0.5);
  mesh(box(0.6, 0.03, 0.4), mat("#8e9aa3", { metalness: 0.4, roughness: 0.4 }), 0, 0, 0, tray);
  const trayBreads = [0, 1, 3].map((ty, i) => { const b = makeBread(ty, tray); b.position.set(-0.18 + i * 0.18, 0.02, 0); b.scale.setScalar(0.8); return b; });

  const P_OVEN = V(-2.3, -1.35);
  const GD_C = V(GX, (GD_Z0 + GD_Z1) / 2);
  const TO_DISPLAY = [P_OVEN, V(-0.4, -1.75), V(GX - 0.5, GD_C.z), V(GX + 0.6, GD_C.z), V(1.4, -2.6), V(2.0, -2.6)];
  C.p.root.position.copy(P_OVEN);
  let runner = { phase: "pickup", t: 0 };

  // ---------- 독자(손님) + 나 ----------
  const DOOR_C = V(DOOR_X0 + DOOR_W / 2, Z0);
  const OUTSIDE = V(DOOR_C.x, Z0 - 0.7), INSIDE = V(DOOR_C.x, -1.0), REG_SPOT = V(3.95, -1.05);
  const WAIT_SPOTS = [V(5.05, -0.3), V(4.75, 0.15), V(5.2, 0.45)];
  const custLooks = [
    { shirt: "#7bb07a", hair: "#3b2a20", pantsC: "#3d4a63" },
    { shirt: "#e6c35c", hair: "#8a5a3c", pantsC: "#4a3b33" },
    { shirt: "#9fb6e0", hair: "#2b211c", pantsC: "#5c4a3f" },
  ];
  const lines = ["이번 호 나왔나요?", "뉴스레터 받으러 왔어요", "오늘 글 뭐예요?"];
  const readLines = ["읽는 중...", "오 이거 좋다", "읽는 중...", "저장해둬야지"];
  let registerBusy = false;
  function makePaper(parent) {
    const g = new THREE.Group(); parent.add(g); g.position.set(0, 0.42, 0.36); g.rotation.x = -1.0;
    mesh(box(0.34, 0.006, 0.25), mat("#ffffff", { roughness: 0.9 }), 0, 0, 0, g);
    mesh(box(0.26, 0.008, 0.035), mat("#e07a55"), 0, 0.002, -0.08, g);
    for (let i = 0; i < 3; i++) mesh(box(0.26, 0.008, 0.015), mat("#c9bfb5"), 0, 0.002, -0.02 + i * 0.045, g);
    g.visible = false; return g;
  }
  function makeCookie(parent) {
    const g = new THREE.Group(); parent.add(g);
    mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.035, 20), mat("#c98b4a", { roughness: 0.8 }), 0, 0, 0, g);
    for (const [x, z] of [[0.04, 0.02], [-0.03, 0.05], [-0.04, -0.04], [0.03, -0.05], [0, 0]]) mesh(new THREE.SphereGeometry(0.016, 8, 6), mat("#4a2c1d"), x, 0.018, z, g);
    g.position.set(0, -0.52, 0.1); g.rotation.x = 1.2;
    g.visible = false; return g;
  }
  // 장면 속 손님은 분위기용이에요. 방문자 숫자에는 더하지 않아요.
  const customers = custLooks.map((look, i) => {
    const p = makePerson({ hat: false, ...look });
    p.root.position.copy(OUTSIDE); p.root.visible = false;
    return { p, paper: makePaper(p.upper), label: makeLabel("cust", ""), text: "", state: "wait", t: -i * 4 - 4, waitSpot: WAIT_SPOTS[i] };
  });
  const me = { p: makePerson({ hat: false, shirt: "#ff8a5c", hair: "#2b211c", pantsC: "#3d4a63" }), state: "wait", t: -1.0, status: "입장 중", waitSpot: V(4.55, -0.45) };
  me.p.root.position.copy(OUTSIDE); me.p.root.visible = false;
  me.paper = makePaper(me.p.upper);
  me.cookie = makeCookie(me.p.arms[1]);
  me.label = makeLabel("me", '<span class="name">나</span><span class="st"></span>'); me.labelSt = me.label.querySelector(".st");
  const meRing = mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 32), new THREE.MeshBasicMaterial({ color: "#ff8a5c" }), 0, 0.02, 0);
  meRing.rotation.x = -Math.PI / 2; meRing.visible = false; meRing.castShadow = false;
  const cookieD = makeCookie(D.p.arms[1]);

  // ---------- UI / 게임 상태 ----------
  let selected = null;
  function toast(msg) { const t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 1800); }
  function gainXp(a) { a.done++; }

  // ---------- 우측 크루 패널 + 프로필 ----------
  const avatar = (a) => `<span class="av" style="background:${a.color}">${esc(a.admin ? a.name[0].toUpperCase() : a.name[0])}</span>`;
  const crewOrder = [agents[3], agents[0], agents[1], agents[2]];
  crewOrder.forEach((a) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "crew-item" + (a.admin ? " admin" : "");
    b.innerHTML = `${avatar(a)}<span class="ci-text"><span class="ci-name">${esc(a.name)}${a.admin ? '<span class="badge">관리자</span>' : ""}</span><span class="ci-role">${a.admin ? "내 정보 보기" : a.role}</span><span class="ci-st"></span></span>`;
    b.onclick = () => openProfile(selected === a ? null : a);
    $("crew").appendChild(b); created.push(b);
    a.crewEl = b; a.crewSt = b.querySelector(".ci-st");
  });
  function profileHTML(a) {
    if (a.admin) {
      const links = ADMIN.links.filter((l) => l.url);
      return `<div class="head">${avatar(a)}<div><h3>${esc(ADMIN.name)}<span class="badge">관리자</span></h3><div class="sub">${esc(ADMIN.title)}</div></div></div>
        ${ADMIN.bio ? `<div class="desc">${esc(ADMIN.bio)}</div>` : ""}
        <div class="row"><span>지금</span><b class="p-st"></b></div>
        <div class="row"><span>${a.workLabel}</span><b class="p-done"></b></div>
        ${links.length ? `<div class="links">${links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("")}</div>` : ""}`;
    }
    return `<div class="head">${avatar(a)}<div><h3>${esc(a.name)}</h3><div class="sub">${a.role}</div></div></div>
      <div class="desc">${a.desc}</div>
      <div class="row"><span>지금</span><b class="p-st"></b></div>
      <div class="row"><span>${a.workLabel}</span><b class="p-done"></b></div>`;
  }
  function openProfile(a) {
    selected = a;
    agents.forEach((x) => { x.crewEl.classList.toggle("on", x === a); x.label.classList.toggle("sel", x === a); });
    $("profile").classList.toggle("show", !!a);
    if (!a) return;
    $("pBody").innerHTML = profileHTML(a);
    $("profile").style.top = (a.crewEl.offsetTop + $("crew").offsetTop - 8) + "px";
    a.bounce = 1;
    renderCard();
  }
  $("pClose").onclick = () => openProfile(null);
  function renderCard() {
    agents.forEach((a) => { if (a.crewSt.textContent !== a.status) a.crewSt.textContent = a.status; });
    if (!selected) return;
    const q = (s) => $("pBody").querySelector(s);
    q(".p-st").textContent = selected.status;
    q(".p-done").textContent = selected.done + selected.unit;
  }
  const tmp = new THREE.Vector3();
  // 말풍선이 화면 밖으로 잘리지 않게 좌우를 안쪽으로 당겨요.
  function place(el, x, y) {
    const hw = el.offsetWidth / 2, W = hero.clientWidth;
    el.style.left = Math.min(Math.max(x, hw + 6), W - hw - 6) + "px"; el.style.top = y + "px";
  }
  function toScreen(v) { tmp.copy(v).project(camera); return [(tmp.x + 1) / 2 * renderer.domElement.clientWidth, (1 - tmp.y) / 2 * renderer.domElement.clientHeight]; }
  function floatText(text, worldPos) {
    const el = document.createElement("div"); el.className = "float"; el.textContent = text;
    const [x, y] = toScreen(worldPos); el.style.left = x + "px"; el.style.top = y + "px";
    hero.appendChild(el);
    requestAnimationFrame(() => { el.style.top = (y - 50) + "px"; el.style.opacity = 0; });
    setTimeout(() => el.remove(), 1300);
  }
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const pickables = []; agents.forEach((a) => a.p.root.traverse((o) => o.isMesh && pickables.push(o)));
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    return hit ? hit.object.userData.agent : null;
  }
  const parallax = new THREE.Vector2();
  renderer.domElement.addEventListener("pointermove", (e) => {
    renderer.domElement.style.cursor = pick(e) ? "pointer" : "default";
    const r = hero.getBoundingClientRect();
    parallax.set((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
  });
  renderer.domElement.addEventListener("click", (e) => {
    const a = pick(e);
    if (a || selected) openProfile(a);
  });

  // ---------- 동작 ----------
  const clock = new THREE.Clock();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let lastKnead = 0;
  let handDoneT = -99;

  function updateRunner(dt) {
    const p = C.p; runner.t += dt;
    const carrying = runner.phase === "deliver" || runner.phase === "drop";
    const armT = (carrying || runner.phase === "pickup") ? -1.3 : 0.15 * Math.sin(runner.t * 10);
    p.arms.forEach((a) => a.rotation.x += (armT - a.rotation.x) * 0.2);
    tray.visible = carrying || runner.phase === "pickup";
    trayBreads.forEach((b) => b.visible = carrying || (runner.phase === "pickup" && runner.t > 1));
    if (runner.phase === "pickup") {
      standStill(p); turnTo(p.root, Math.PI, 0.1); C.status = "빵 꺼내는 중";
      if (runner.t > 1.8) { runner = { phase: "deliver", t: 0, path: TO_DISPLAY, toDisp: true }; gainXp(B); }
    } else if (runner.phase === "deliver") {
      C.status = p.root.position.x > GX ? "매장 진열대로 가는 중" : "매장으로 나가는 중";
      if (walkStep(p, runner.path, runner.t, 1.4)) runner = { ...runner, phase: "drop", t: 0 };
    } else if (runner.phase === "drop") {
      standStill(p); turnTo(p.root, 0, 0.12);
      if (runner.added === undefined) {
        runner.added = 0;
        runner.swap = Math.max(0, 3 - (dispSlots.length - dispRack.arr.length));
      }
      C.status = (runner.swap || runner.swapped) ? "새 빵으로 교체 중" : "진열대 채우는 중";
      if (runner.swap && runner.t > 0.3) { dispRack.shift(runner.swap); runner.swap = 0; runner.swapped = true; }
      const reach = Math.max(0, Math.sin(runner.t * 7));
      p.arms[1].rotation.x = -1.3 - 0.35 * reach;
      while (runner.added < 3 && runner.t > 0.5 + runner.added * 0.4) {
        dispRack.add(trayBreads[runner.added].userData.type);
        trayBreads[runner.added].visible = false;
        runner.added++;
      }
      for (let i = 0; i < runner.added; i++) trayBreads[i].visible = false;
      if (runner.t > 1.8) { gainXp(C); runner = { phase: "back", t: 0, path: [...runner.path].reverse() }; }
    } else if (runner.phase === "back") {
      C.status = "주방으로 복귀";
      if (walkStep(p, runner.path, runner.t, 1.7)) runner = { phase: "pickup", t: 0 };
    }
  }

  const seatTmp = new THREE.Vector3();
  function freeSeat() { return seats.find((s) => !s.taken); }
  function sitPose(p, seat) {
    p.root.position.lerp(seatTmp.set(seat.pos.x, -0.03, seat.pos.z), 0.3);
    turnTo(p.root, seat.ang, 0.2);
    p.legs.forEach((l) => l.rotation.x += (-1.45 - l.rotation.x) * 0.25);
  }
  function armsTo(p, v, k = 0.2) { p.arms.forEach((a) => a.rotation.x += (v - a.rotation.x) * k); }
  function faceTo(p, pt, k = 0.15) { turnTo(p.root, Math.atan2(pt.x - p.root.position.x, pt.z - p.root.position.z), k); }
  function pathToSeat(from, seat, fallback) { return seat ? [from, seat.approach, seat.pos] : [from, fallback]; }

  function updateCustomer(c, dt) {
    const p = c.p; c.t += dt;
    switch (c.state) {
      case "wait":
        if (c.t > 0) { c.state = "enter"; c.t = 0; p.root.visible = true; c.paper.visible = false; p.upper.rotation.set(0, 0, 0); }
        return;
      case "enter":
        armsTo(p, 0.15 * Math.sin(c.t * 10), 0.3);
        c.text = "";
        if (walkStep(p, [OUTSIDE, INSIDE, c.waitSpot], c.t, 1.2)) { c.state = "queue"; c.t = 0; }
        break;
      case "queue":
        standStill(p); faceTo(p, REG_SPOT);
        if (!registerBusy && me.state !== "queue") { registerBusy = true; c.state = "toReg"; c.t = 0; c.from = p.root.position.clone(); c.text = ""; }
        else c.text = "차례 기다리는 중";
        break;
      case "toReg":
        armsTo(p, 0.15 * Math.sin(c.t * 10), 0.3);
        if (walkStep(p, [c.from, REG_SPOT], c.t, 1.2)) { c.state = "receive"; c.t = 0; c.text = lines[Math.floor(Math.random() * lines.length)]; }
        break;
      case "receive":
        standStill(p); turnTo(p.root, Math.PI, 0.15);
        if (c.t > 1.0) { c.paper.visible = true; armsTo(p, -0.9); }
        if (c.t > 2.0) {
          gainXp(D); handDoneT = clock.elapsedTime; registerBusy = false;
          c.seat = freeSeat(); if (c.seat) c.seat.taken = c;
          c.dest = pathToSeat(p.root.position.clone(), c.seat, V(1.3 + Math.random() * 1.2, -0.7));
          c.state = "toSeat"; c.t = 0; c.text = "";
        }
        break;
      case "toSeat":
        armsTo(p, -0.5);
        if (walkStep(p, c.dest, c.t, 1.2)) { c.state = "read"; c.t = 0; c.dur = 7 + Math.random() * 4; }
        break;
      case "read":
        if (c.seat) sitPose(p, c.seat); else { standStill(p); turnTo(p.root, Math.PI, 0.1); }
        armsTo(p, -1.05); p.upper.rotation.x = 0.08 + 0.03 * Math.sin(c.t * 0.8);
        c.text = readLines[Math.floor(c.t / 2.5) % readLines.length];
        if (c.t > c.dur) {
          c.exitPath = c.seat ? [c.seat.pos.clone(), c.seat.approach, INSIDE, OUTSIDE] : [p.root.position.clone().setY(0), INSIDE, OUTSIDE];
          if (c.seat) c.seat.taken = null;
          c.seat = null; p.upper.rotation.set(0, 0, 0);
          c.state = "exit"; c.t = 0; c.text = "잘 읽었어요!";
        }
        break;
      case "exit":
        armsTo(p, -0.5);
        if (c.t > 1.2) c.text = "";
        if (walkStep(p, c.exitPath, c.t, 1.2)) { c.state = "wait"; c.t = -2 - Math.random() * 3; p.root.visible = false; }
        break;
    }
  }

  // ---------- 나(방문자) ----------
  function updateMe(dt) {
    const p = me.p; me.t += dt;
    switch (me.state) {
      case "wait":
        if (me.t > 0) {
          me.state = "enter"; me.t = 0; p.root.visible = true; meRing.visible = true;
          floatText("어서 오세요!", new THREE.Vector3(DOOR_C.x, 2.4, Z0 + 0.3));
        }
        return;
      case "enter":
        armsTo(p, 0.15 * Math.sin(me.t * 10), 0.3); me.status = "입장 중";
        if (walkStep(p, [OUTSIDE, INSIDE, me.waitSpot], me.t, 1.3)) { me.state = "queue"; me.t = 0; }
        break;
      case "queue":
        standStill(p); faceTo(p, REG_SPOT); me.status = "차례 기다리는 중";
        if (!registerBusy) { registerBusy = true; me.state = "toReg"; me.t = 0; me.from = p.root.position.clone(); }
        break;
      case "toReg":
        armsTo(p, 0.15 * Math.sin(me.t * 10), 0.3); me.status = "카운터로 가는 중";
        if (walkStep(p, [me.from, REG_SPOT], me.t, 1.3)) { me.state = "receive"; me.t = 0; }
        break;
      case "receive":
        standStill(p); turnTo(p.root, Math.PI, 0.15); me.status = "쿠키 받는 중";
        cookieD.visible = me.t < 1.0;
        if (me.t > 1.0) { me.cookie.visible = true; p.arms[1].rotation.x += (-0.9 - p.arms[1].rotation.x) * 0.2; }
        if (me.t > 1.7) {
          // 이미 오늘 쿠키를 읽은 사람에게는 팝업을 다시 띄우지 않아요.
          if (opts.seen) finishCookie("yes");
          else { me.state = "popup"; me.t = 0; openCookiePop(); }
        }
        break;
      case "popup":
        standStill(p); me.status = "쿠키 받음!";
        break;
      case "toSeat":
        armsTo(p, -0.5);
        if (walkStep(p, me.dest, me.t, 1.2)) { me.state = "sit"; me.t = 0; }
        break;
      case "sit":
        if (me.seat) sitPose(p, me.seat); else { standStill(p); turnTo(p.root, Math.PI * 0.25, 0.1); }
        if (me.choice === "yes") { me.cookie.visible = false; me.paper.visible = true; armsTo(p, -1.05); p.upper.rotation.x = 0.08; me.status = TODAY_POST ? "오늘의 쿠키 읽는 중" : "첫 쿠키 기다리는 중"; }
        else { armsTo(p, -0.6); me.status = "쿠키는 나중에 읽기"; }
        break;
    }
    meRing.position.set(p.root.position.x, 0.02, p.root.position.z);
    meRing.scale.setScalar(1 + 0.08 * Math.sin(clock.elapsedTime * 4));
  }
  function finishCookie(choice) {
    me.choice = choice; registerBusy = false;
    gainXp(D); handDoneT = clock.elapsedTime;
    me.seat = freeSeat(); if (me.seat) me.seat.taken = me;
    me.dest = pathToSeat(me.p.root.position.clone(), me.seat, V(2.9, -0.4));
    me.state = "toSeat"; me.t = 0;
    if (TODAY_POST) $("cookieChip")?.classList.add("show");
  }

  // ---------- 팝업 / 오늘의 글 ----------
  function openCookiePop() { $("cookieBg").classList.add("show"); setTimeout(() => $("yesBtn")?.focus(), 50); }
  function showArticle() {
    if (!TODAY_POST) return;
    $("aDate").textContent = TODAY_POST.date;
    $("aTitle").textContent = TODAY_POST.title;
    $("aMeta").textContent = `${TODAY_POST.issue} · ${TODAY_POST.readTime} 읽기`;
    const body = $("aBody"); body.replaceChildren(...TODAY_POST.paragraphs.map((t) => { const p = document.createElement("p"); p.textContent = t; return p; }));
    $("articleBg").classList.add("show");
    setTimeout(() => $("aClose")?.focus(), 50);
    opts.onSeen();
  }
  /** 쿠키레터 받기: 팝업을 닫고 히어로의 이메일 칸으로 바로 가요. */
  function goSubscribe() {
    $("cookieBg").classList.remove("show");
    $("articleBg")?.classList.remove("show");
    const input = hero.querySelector('#subscribe input[type="email"]');
    input?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    input?.focus({ preventScroll: true });
  }
  const pop = hero.querySelector(".pop");
  const timers = [];
  $("yesBtn").onclick = () => {
    if (!TODAY_POST) {
      // 글이 아직 없으면 이메일 칸으로 안내해요.
      $("cookieBg").classList.remove("show"); finishCookie("no");
      goSubscribe();
      return;
    }
    $("cookieWrap").classList.add("crack");
    pop.classList.add("busy");
    timers.push(setTimeout(() => {
      $("cookieBg").classList.remove("show"); showArticle(); finishCookie("yes");
      timers.push(setTimeout(() => { $("cookieWrap").classList.remove("crack"); pop.classList.remove("busy"); }, 400));
    }, reduce ? 0 : 950));
  };
  $("noBtn").onclick = () => {
    $("cookieBg").classList.remove("show"); finishCookie("no");
    if (TODAY_POST) toast('오른쪽 위 "오늘의 쿠키"에서 언제든 읽을 수 있어요');
  };
  // 글이 없으면 글 팝업과 "오늘의 쿠키" 버튼이 화면에 없어요.
  const closeArticle = () => $("articleBg")?.classList.remove("show");
  if (TODAY_POST) {
    $("aClose").onclick = closeArticle;
    $("articleBg").onclick = (e) => { if (e.target === $("articleBg")) closeArticle(); };
    $("cookieChip").onclick = () => { showArticle(); me.choice = "yes"; };
    $("aSub").onclick = goSubscribe;
  }
  const onKey = (e) => {
    if (e.key !== "Escape") return;
    if ($("articleBg")?.classList.contains("show")) closeArticle();
    else if ($("cookieBg").classList.contains("show")) $("noBtn").click();
    else if (selected) openProfile(null);
  };
  document.addEventListener("keydown", onKey);

  function updateDoor(door, near, openAng) {
    const tgt = near ? openAng : 0;
    door.rotation.y += (tgt - door.rotation.y) * 0.12;
  }

  let raf = 0;
  function animate() {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05) * (reduce ? 0.3 : 1);
    const t = clock.elapsedTime;

    // A: 반죽
    const k = Math.sin(t * 5);
    A.p.upper.rotation.x = 0.22 + 0.08 * k;
    A.p.arms.forEach((a) => a.rotation.x = -1.15 + 0.22 * k);
    const squash = 1 - 0.22 * Math.max(0, k);
    dough.scale.set(1 / Math.sqrt(squash), 0.55 * squash, 1 / Math.sqrt(squash));
    if (t - lastKnead > 3) { lastKnead = t; gainXp(A); A.status = ["반죽 치대는 중", "발효 체크 중", "반죽 접는 중"][Math.floor(t / 3) % 3]; }

    // B: 오븐
    const reach = Math.max(0, Math.sin(t * 1.3));
    B.p.arms[1].rotation.x = -0.4 - 0.9 * reach;
    B.p.arms[0].rotation.x = -0.2 - 0.5 * reach;
    B.p.upper.rotation.x = 0.12 * reach;
    B.status = reach > 0.6 ? "오븐에 넣는 중" : "굽는 중";
    ovenWin.material.emissiveIntensity = 1.4 + 0.4 * Math.sin(t * 7) * Math.sin(t * 2.3);
    ovenLight.intensity = 5 + 1.5 * Math.sin(t * 6.1);

    updateRunner(dt);
    customers.forEach((c) => updateCustomer(c, dt));
    updateMe(dt);
    const handing = customers.some((c) => c.state === "receive") || me.state === "receive";

    tmp.copy(C.p.root.position); tmp.y = 0;
    updateDoor(glassDoor, tmp.distanceTo(GD_C) < 1.1, 1.35);
    updateDoor(shopDoor, [...customers, me].some((c) => c.p.root.visible && c.p.root.position.distanceTo(DOOR_C) < 1.2), -1.4);

    // D: 안내 데스크
    if (handing) {
      D.p.arms[1].rotation.x += (-1.3 - D.p.arms[1].rotation.x) * 0.2;
      D.p.arms[0].rotation.x += (-0.5 - D.p.arms[0].rotation.x) * 0.2;
      D.status = me.state === "receive" ? "오늘의 쿠키 건네는 중" : "뉴스레터 건네는 중";
    } else {
      D.p.arms.forEach((a) => a.rotation.x *= 0.9);
      D.p.upper.rotation.z = 0.04 * Math.sin(t * 1.5);
      D.status = me.state === "popup" ? "대답 기다리는 중" : t - handDoneT < 1.5 ? "즐거운 읽기 되세요!" : ([...customers, me].some((c) => c.state === "queue") ? "독자 응대 중" : "독자 기다리는 중");
    }

    [...shelfRack.arr, ...dispRack.arr].forEach((b) => {
      if (b.userData.pop < 1) { b.userData.pop = Math.min(1, b.userData.pop + dt * 3); const q = b.userData.pop; b.scale.setScalar(b.userData.s * (q < 0.7 ? q / 0.7 * 1.2 : 1.2 - (q - 0.7) / 0.3 * 0.2)); }
    });
    agents.forEach((a) => { if (a.bounce) { a.bounce = Math.max(0, a.bounce - dt * 2.5); a.p.root.scale.setScalar(1 + 0.12 * Math.sin(a.bounce * Math.PI)); } });

    camera.position.set(camBase.x + parallax.x * 1.2, camBase.y - parallax.y * 0.6, camBase.z - parallax.x * 1.2);
    camera.lookAt(target);
    renderer.render(scene, camera);

    agents.forEach((a) => {
      a.p.root.getWorldPosition(tmp); tmp.y += 2.35;
      const [x, y] = toScreen(tmp);
      place(a.label, x, y);
      if (a.labelSt.textContent !== a.status) a.labelSt.textContent = a.status;
    });
    customers.forEach((c) => {
      const show = !!c.text && c.state !== "wait" && c.p.root.position.z > Z0 + 0.2;
      c.label.style.opacity = show ? 1 : 0;
      if (show) {
        c.p.root.getWorldPosition(tmp); tmp.y += 1.95;
        const [x, y] = toScreen(tmp);
        place(c.label, x, y);
        if (c.label.textContent !== c.text) c.label.textContent = c.text;
      }
    });
    me.label.style.opacity = me.p.root.visible && me.p.root.position.z > Z0 + 0.2 ? 1 : 0;
    me.p.root.getWorldPosition(tmp); tmp.y += 2.0;
    { const [x, y] = toScreen(tmp); place(me.label, x, y); }
    if (me.labelSt.textContent !== me.status) me.labelSt.textContent = me.status;
    renderCard();
  }

  // 화면에 보일 때만 돌려요 (스크롤로 지나가거나 탭을 숨기면 멈춤).
  let onScreen = true;
  function sync() {
    const run = onScreen && !document.hidden;
    if (run && !raf) { clock.getDelta(); animate(); }
    else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); });
  io.observe(hero);
  document.addEventListener("visibilitychange", sync);
  animate();

  return () => {
    cancelAnimationFrame(raf); raf = 0;
    timers.forEach(clearTimeout);
    io.disconnect(); ro.disconnect();
    document.removeEventListener("visibilitychange", sync);
    document.removeEventListener("keydown", onKey);
    for (const k of ["pClose", "yesBtn", "noBtn", "aClose", "articleBg", "cookieChip", "aSub"]) { const el = $(k); if (el) el.onclick = null; }
    hero.querySelectorAll(".float").forEach((el) => el.remove());
    created.forEach((el) => el.remove());
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      ms.forEach((m) => { m.map?.dispose(); m.dispose(); });
    });
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
