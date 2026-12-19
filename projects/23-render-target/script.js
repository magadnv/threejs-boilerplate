import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const canvas = document.querySelector("#scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const groesseBildschirm = () => renderer.getDrawingBufferSize(new THREE.Vector2());

/* ================= Welt B: Aqua, schwebende Kugeln ================= */
const innen = new THREE.Scene();
innen.background = new THREE.Color("#6fc9cf");
innen.fog = new THREE.Fog("#6fc9cf", 4, 13);

const innenKamera = new THREE.PerspectiveCamera(45, 1, 0.1, 40);

innen.add(new THREE.HemisphereLight("#ffffff", "#2a8f99", 1.6));
const sonne = new THREE.DirectionalLight("#fff6e8", 2.4);
sonne.position.set(3, 5, 2);
innen.add(sonne);

const welle = new THREE.Group();
innen.add(welle);
const kugelForm = new THREE.SphereGeometry(1, 48, 32);
const kugelStoff = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35 });
const kugeln = [];
// Boden, damit hinter dem Portal ein Raum entsteht
const boden = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: "#8fdade", roughness: 0.9 })
);
boden.rotation.x = -Math.PI / 2;
boden.position.y = -2.9;
welle.add(boden);
for (let i = 0; i < 44; i++) {
  const k = new THREE.Mesh(kugelForm, kugelStoff);
  k.scale.setScalar(0.15 + Math.random() * 0.45);
  k.userData = {
    x: (Math.random() - 0.5) * 9,
    y: (Math.random() - 0.5) * 5,
    z: (Math.random() - 0.5) * 9,
    tempo: 0.2 + Math.random() * 0.5,
    phase: Math.random() * Math.PI * 2,
  };
  welle.add(k);
  kugeln.push(k);
}

/* ================= Render Targets ================= */
const rt = new THREE.WebGLRenderTarget(512, 512); // Würfel: quadratisch
const voll = groesseBildschirm();
const rtB = new THREE.WebGLRenderTarget(voll.x, voll.y); // Welt B in Bildschirmgröße
const rtA = new THREE.WebGLRenderTarget(voll.x, voll.y); // Welt A in Bildschirmgröße

/* ================= Welt A: der helle Raum ================= */
const aussen = new THREE.Scene();
aussen.background = new THREE.Color("#f3f1ec");

const kamera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 60);

function schattenFlaeche(b, t) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const v = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  v.addColorStop(0, "rgba(20,20,20,0.28)");
  v.addColorStop(1, "rgba(20,20,20,0)");
  g.fillStyle = v;
  g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(b, t),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}

// --- Würfel
const wuerfelGruppe = new THREE.Group();
const wuerfel = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial({ map: rt.texture }));
const s1 = schattenFlaeche(4.2, 4.2);
s1.position.y = -1.35;
wuerfelGruppe.add(wuerfel, s1);
aussen.add(wuerfelGruppe);

// --- Portal: eine Fläche, die ein Loch in Welt A schneidet
const portalKamera = new THREE.PerspectiveCamera();
const portalStoff = new THREE.ShaderMaterial({
  uniforms: {
    uBild: { value: rtB.texture },
    uBildschirm: { value: voll.clone() },
  },
  vertexShader: /* glsl */ `
    void main() {
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uBild;
    uniform vec2 uBildschirm;
    void main() {
      // nicht die UV der Fläche, sondern: wo sitzt dieser Pixel auf dem Bildschirm?
      vec2 uv = gl_FragCoord.xy / uBildschirm;
      gl_FragColor = texture2D(uBild, uv);
      #include <colorspace_fragment>
    }`,
});
const portalGruppe = new THREE.Group();
const pb = 2.2, ph = 3.2, rahmen = 0.06;
const portal = new THREE.Mesh(new THREE.PlaneGeometry(pb, ph), portalStoff);
portalGruppe.add(portal);
const rahmenStoff = new THREE.MeshBasicMaterial({ color: "#141414" });
for (const [w, h, x, y] of [
  [pb + rahmen * 2, rahmen, 0, ph / 2 + rahmen / 2],
  [pb + rahmen * 2, rahmen, 0, -ph / 2 - rahmen / 2],
  [rahmen, ph, -pb / 2 - rahmen / 2, 0],
  [rahmen, ph, pb / 2 + rahmen / 2, 0],
]) {
  const r = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), rahmenStoff);
  r.position.set(x, y, 0);
  portalGruppe.add(r);
}
const s2 = schattenFlaeche(3.6, 1.6);
s2.position.y = -ph / 2 - 0.08;
portalGruppe.add(s2);
aussen.add(portalGruppe);

// --- Übergang: Bildschirm-Quad mischt zwei fertige Bilder
const quadSzene = new THREE.Scene();
const quadKamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const mischStoff = new THREE.ShaderMaterial({
  uniforms: {
    uVon: { value: rtA.texture },
    uNach: { value: rtB.texture },
    uMitte: { value: new THREE.Vector2(0.5, 0.5) },
    uFortschritt: { value: 0 },
    uRauschen: { value: 1 },
    uSeite: { value: window.innerWidth / window.innerHeight },
    uZeit: { value: 0 },
    uReichweite: { value: 1.5 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uVon, uNach;
    uniform vec2 uMitte;
    uniform float uFortschritt, uRauschen, uSeite, uZeit, uReichweite;
    varying vec2 vUv;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float wert(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
    }
    float rauschen(vec2 p) {
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 5; i++) { s += a * wert(p); p *= 2.03; a *= 0.5; }
      return s;
    }

    void main() {
      vec2 p = (vUv - uMitte) * vec2(uSeite, 1.0);
      float d = length(p);
      float kante = d + rauschen(vUv * vec2(uSeite, 1.0) * 5.0 + uZeit * 0.15) * 0.35 * uRauschen;
      float r = uFortschritt * (uReichweite + 0.4 * uRauschen);
      float weich = 0.004 + 0.03 * uRauschen;
      float maske = 1.0 - smoothstep(r - weich, r + weich, kante);

      vec4 farbe = mix(texture2D(uVon, vUv), texture2D(uNach, vUv), maske);
      // feuchter Rand, wie Tinte, die sich ins Papier zieht
      float rand = 1.0 - smoothstep(0.0, 0.05, abs(kante - r));
      farbe.rgb *= 1.0 - rand * 0.18 * uRauschen * step(0.001, uFortschritt) * step(uFortschritt, 0.999);
      gl_FragColor = farbe;
      #include <colorspace_fragment>
    }`,
  depthTest: false,
  depthWrite: false,
});
quadSzene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mischStoff));

const controls = new OrbitControls(kamera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;

/* ================= Modi ================= */
const abstand = () => {
  const a = window.innerWidth / window.innerHeight;
  return a < 1 ? 1 / a : 1;
};

const MODI = {
  wuerfel: {
    zeileAn: "renderer.setRenderTarget(rt);",
    zeileAus: "// renderer.setRenderTarget(rt);",
    code: [
      "renderer.render(innen, innenKamera);",
      "renderer.setRenderTarget(null);",
      "renderer.render(aussen, kamera);",
    ],
    hinweis: "Ziehen zum Drehen",
    kamera: [4.2, 2.6, 6.2],
    aha: {
      id: "friert",
      text: "Die Welt im Würfel friert ein. Das Target behält sein letztes Bild, bis du wieder hineinmalst. Welt B landet jetzt direkt auf dem Bildschirm und wird sofort von Welt A übermalt.",
    },
  },
  portal: {
    zeileAn: "portalKamera.copy(kamera);",
    zeileAus: "// portalKamera.copy(kamera);",
    code: [
      "renderer.setRenderTarget(rtB);",
      "renderer.render(innen, portalKamera);",
      "",
      "// im Shader der Fläche:",
      "vec2 uv = gl_FragCoord.xy / uBildschirm;",
    ],
    hinweis: "Ziehen: um das Fenster herumgehen",
    kamera: [1.6, 0.4, 6.8],
    aha: {
      id: "plakat",
      text: "Ohne diese Zeile ist es ein Plakat. Erst wenn die Kamera drinnen deiner folgt, liegt Welt B wirklich hinter dem Fenster.",
    },
  },
  uebergang: {
    zeileAn: "kante = d + rauschen(uv * 5.0) * 0.35;",
    zeileAus: "kante = d; // + rauschen(uv * 5.0) * 0.35",
    code: [
      "maske = 1.0 - smoothstep(r - w, r + w, kante);",
      "farbe = mix(weltA, weltB, maske);",
      "",
      "// rtA = Welt A, rtB = Welt B, jedes Bild neu",
    ],
    hinweis: "Tippen: die andere Welt läuft von dort aus ein",
    kamera: [4.2, 2.6, 6.2],
    aha: {
      id: "kante",
      text: "Die Kante macht den Look. Ohne Rauschen ist es ein Kreis wie aus einer Folien-App. Mit Rauschen zieht Welt B ein wie Tinte ins Papier.",
    },
  },
};

let modus = "wuerfel";
let aktuell = "A";
let laeuft = null;
const zeileAn = { wuerfel: true, portal: true, uebergang: true };

const codeEl = document.querySelector("#code");
const ahaListe = document.querySelector("#ahas");
const gesehen = new Set();
function aha(id, text) {
  if (gesehen.has(id)) return;
  gesehen.add(id);
  const li = document.createElement("li");
  li.textContent = text;
  ahaListe.prepend(li);
}

function zeichneCode() {
  const m = MODI[modus];
  const an = zeileAn[modus];
  codeEl.innerHTML = "";
  const z = document.createElement("span");
  z.id = "zeile";
  z.className = "z mark" + (an ? "" : " aus");
  z.textContent = an ? m.zeileAn : m.zeileAus;
  z.addEventListener("click", () => {
    zeileAn[modus] = !zeileAn[modus];
    if (!zeileAn[modus]) aha(m.aha.id, m.aha.text);
    zeichneCode();
  });
  codeEl.append(z);
  for (const zeile of m.code) {
    const s = document.createElement("span");
    s.className = "z";
    s.textContent = zeile || " ";
    codeEl.append(s);
  }
}

function setzeModus(neu) {
  modus = neu;
  const m = MODI[neu];
  document.querySelectorAll(".modi button").forEach((b) => b.classList.toggle("an", b.dataset.modus === neu));
  document.querySelector("#regler").hidden = neu !== "wuerfel";
  document.querySelector("#hinweis").textContent = m.hinweis;

  wuerfelGruppe.visible = neu !== "portal";
  portalGruppe.visible = neu === "portal";

  // Welt B im Portal hinter die Fläche schieben, sonst um die Mitte
  welle.position.z = neu === "portal" ? -4.2 : 0;
  welle.scale.setScalar(neu === "portal" ? 0.55 : 1);
  innen.fog.near = neu === "wuerfel" ? 4 : 6;
  innen.fog.far = neu === "wuerfel" ? 13 : 24;

  kamera.position.set(...m.kamera).multiplyScalar(abstand());
  controls.target.set(0, 0, 0);
  if (neu === "portal") {
    controls.minAzimuthAngle = -1.0;
    controls.maxAzimuthAngle = 1.0;
    controls.minPolarAngle = 1.1;
    controls.maxPolarAngle = 1.9;
  } else {
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI;
  }
  controls.minDistance = 4;
  controls.maxDistance = 20;
  controls.update();

  if (neu === "uebergang") {
    aktuell = "A";
    laeuft = null;
    mischStoff.uniforms.uFortschritt.value = 0;
    mischStoff.uniforms.uVon.value = rtA.texture;
    mischStoff.uniforms.uNach.value = rtB.texture;
  }
  zeichneCode();
}
document.querySelectorAll(".modi button").forEach((b) => b.addEventListener("click", () => setzeModus(b.dataset.modus)));

// Würfel: Auflösung
const groesse = document.querySelector("#groesse");
groesse.addEventListener("input", () => {
  const n = 2 ** Number(groesse.value);
  rt.setSize(n, n);
  document.querySelector("#aufl").textContent = n;
  document.querySelector("#aufl2").textContent = n;
  if (n <= 32) {
    aha(
      "klein",
      "Das Target ist ein eigenes Bild mit eigener Größe, unabhängig vom Bildschirm. Kleiner heißt schneller, aber pixelig. Für Spiegel und Portale reicht oft die halbe Auflösung."
    );
  }
});

// Portal: erstes Herumgehen
controls.addEventListener("start", () => {
  if (modus === "portal" && zeileAn.portal) {
    setTimeout(
      () =>
        aha(
          "loch",
          "Die Fläche zeigt kein Bild, sie schneidet ein Loch. Jeder Pixel liest Welt B genau an der Stelle, an der er auf dem Bildschirm sitzt. Deshalb verschiebt sich drinnen alles mit dir."
        ),
      1200
    );
  }
});

/* ================= Schleife ================= */
const uhr = new THREE.Timer();
const sanft = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const DAUER = 2.2;

// Übergang: Tippen startet die Welle an dieser Stelle
let runter = null;
canvas.addEventListener("pointerdown", (e) => (runter = { x: e.clientX, y: e.clientY }));
canvas.addEventListener("pointerup", (e) => {
  if (modus !== "uebergang" || !runter || laeuft) return;
  if (Math.hypot(e.clientX - runter.x, e.clientY - runter.y) > 6) return; // war ein Ziehen
  const u = mischStoff.uniforms;
  u.uMitte.value.set(e.clientX / window.innerWidth, 1 - e.clientY / window.innerHeight);
  u.uVon.value = aktuell === "A" ? rtA.texture : rtB.texture;
  u.uNach.value = aktuell === "A" ? rtB.texture : rtA.texture;
  // so weit muss die Welle laufen: bis zur fernsten Ecke
  const a = window.innerWidth / window.innerHeight;
  const mx = u.uMitte.value.x, my = u.uMitte.value.y;
  u.uReichweite.value = Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => Math.hypot((x - mx) * a, y - my))) + 0.05;
  u.uFortschritt.value = 0;
  laeuft = { start: uhr.getElapsed() };
});

function frame() {
  uhr.update();
  const t = uhr.getElapsed();

  for (const k of kugeln) {
    const d = k.userData;
    k.position.set(d.x + Math.sin(t * d.tempo + d.phase) * 0.6, d.y + Math.sin(t * d.tempo * 1.3 + d.phase) * 0.5, d.z);
  }
  innenKamera.position.set(Math.sin(t * 0.15) * 7, 1.2, Math.cos(t * 0.15) * 7);
  innenKamera.lookAt(0, 0, 0);
  wuerfel.rotation.y = t * 0.12;
  controls.update();

  if (modus === "wuerfel") {
    if (zeileAn.wuerfel) renderer.setRenderTarget(rt);
    renderer.render(innen, innenKamera);
    renderer.setRenderTarget(null);
    renderer.render(aussen, kamera);
  }

  if (modus === "portal") {
    if (zeileAn.portal) portalKamera.copy(kamera);
    renderer.setRenderTarget(rtB);
    renderer.render(innen, portalKamera);
    renderer.setRenderTarget(null);
    renderer.render(aussen, kamera);
  }

  if (modus === "uebergang") {
    // der Würfel zeigt weiter seine kleine Welt B
    renderer.setRenderTarget(rt);
    renderer.render(innen, innenKamera);
    // beide Welten laufen, jede in ihr eigenes Bild
    renderer.setRenderTarget(rtA);
    renderer.render(aussen, kamera);
    renderer.setRenderTarget(rtB);
    renderer.render(innen, kamera);
    renderer.setRenderTarget(null);

    const u = mischStoff.uniforms;
    u.uZeit.value = t;
    u.uRauschen.value = zeileAn.uebergang ? 1 : 0;
    if (laeuft) {
      const x = Math.min((t - laeuft.start) / DAUER, 1);
      u.uFortschritt.value = sanft(x);
      if (x >= 1) {
        laeuft = null;
        aktuell = aktuell === "A" ? "B" : "A";
        aha(
          "weiter",
          "Beide Welten laufen die ganze Zeit weiter. Der Shader entscheidet nur pro Pixel, welche er zeigt. Deshalb ist es ein Weiterlaufen, kein Überblenden."
        );
      }
    }
    renderer.render(quadSzene, quadKamera);
  }

  requestAnimationFrame(frame);
}

setzeModus("wuerfel");
frame();

window.addEventListener("resize", () => {
  kamera.aspect = window.innerWidth / window.innerHeight;
  kamera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  const v = groesseBildschirm();
  rtA.setSize(v.x, v.y);
  rtB.setSize(v.x, v.y);
  portalStoff.uniforms.uBildschirm.value.copy(v);
  mischStoff.uniforms.uSeite.value = window.innerWidth / window.innerHeight;
});
