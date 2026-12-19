import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { erstelleWelten } from "./welten.js";

const canvas = document.querySelector("#scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const W = erstelleWelten(renderer);
const { innen, aussen, wuerfel, portalGruppe, portalKamera, mischStoff } = W;

const kamera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 60);
const controls = new OrbitControls(kamera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;

const abstand = () => {
  const a = window.innerWidth / window.innerHeight;
  return a < 1 ? 1 / a : 1;
};
const sanft = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const glatt = (x) => x * x * (3 - 2 * x);

/* ================= Zustand ================= */
let modus = "wuerfel";
const an = {
  wuerfel: true, // setRenderTarget(rt)
  portal: true, // portalKamera.copy(kamera)
  rauschen: true, // Übergang: Kante
  brechung: true, // Übergang: Brechung
};
let tunnel = 0; // 0 = Welt B, 1 = Würfel sieht sich selbst (ein Target), 2 = Ping-Pong
let lesen = W.rtPing, schreiben = W.rtPong;

let hier = "A"; // Portal: in welcher Welt stehst du?
let flug = null;

let aktuell = "A"; // Übergang: welche Welt ist gerade ganz zu sehen?
let welle = null;
const DAUER = 2.2;

/* ================= Ahas ================= */
const ahaListe = document.querySelector("#ahas");
const gesehen = new Set();
function aha(id, text) {
  if (gesehen.has(id)) return;
  gesehen.add(id);
  const li = document.createElement("li");
  li.textContent = text;
  li.dataset.modus = modus;
  li.hidden = false;
  ahaListe.prepend(li);
}
const AHA = {
  friert: "Die Welt im Würfel friert ein. Das Target behält sein letztes Bild, bis du wieder hineinmalst. Welt B landet jetzt direkt auf dem Bildschirm und wird sofort von Welt A übermalt.",
  klein: "Das Target ist ein eigenes Bild mit eigener Größe, unabhängig vom Bildschirm. Kleiner heißt schneller, aber pixelig. Für Spiegel und Portale reicht oft die halbe Auflösung.",
  schleife: "Die GPU weigert sich: Ein Bild kann nicht im selben Moment gelesen und beschrieben werden. Der Würfel wird nicht gezeichnet, deshalb fehlt er in seinem eigenen Bild.",
  tunnel: "Mit zwei Targets geht es: das alte Bild lesen, das neue schreiben, dann tauschen. Jedes Bild enthält das vorige, so entsteht der Tunnel. Genau so laufen Spuren, Nachleuchten und Flüssigkeiten.",
  plakat: "Ohne diese Zeile ist es ein Plakat. Erst wenn die Kamera drinnen deiner folgt, liegt Welt B wirklich hinter dem Fenster.",
  loch: "Die Fläche zeigt kein Bild, sie schneidet ein Loch. Jeder Pixel liest die andere Welt genau an der Stelle, an der er auf dem Bildschirm sitzt. Deshalb verschiebt sich drinnen alles mit dir.",
  hindurch: "Beim Durchgehen tauschen hier und dort nur die Rollen: Die Welt, die eben noch im Target lag, wird jetzt direkt gerendert, und das Portal zeigt die alte. Ein Schnitt ohne Schnitt.",
  chrom: "Die Chromkugel steht in Welt A, spiegelt aber Welt B. Eine CubeCamera rendert B in sechs Richtungen in ein Würfel-Target, die Kugel liest daraus ihre Spiegelung.",
  kante: "Die Kante macht den Look. Ohne Rauschen ist es ein Kreis wie aus einer Folien-App. Mit Rauschen zieht die neue Welt ein wie Tinte ins Papier.",
  brechung: "Die Brechung ist nur ein Versatz beim Lesen: Rot, Grün und Blau werden ein Stück verschoben gelesen, und nur im schmalen Band an der Kante. Ohne sie wirkt die Welle wie Papier, mit ihr wie Wasser.",
  weiter: "Beide Welten laufen die ganze Zeit weiter. Der Shader entscheidet nur pro Pixel, welche er zeigt. Deshalb ist es ein Weiterlaufen, kein Überblenden.",
};

/* ================= Code-Panel ================= */
const rot = (text, klick, aus = false) => ({ text, klick, aus });
const MODI = {
  wuerfel: {
    schritt: "Zwei rote Zeilen. Bei der zweiten erst tippen: Was passiert, wenn der Würfel sich selbst rendert?",
    hinweis: "Ziehen zum Drehen",
    kamera: [4.2, 2.6, 6.2],
    zeilen() {
      const ziel = tunnel === 2 ? "schreiben" : "rt";
      const z = [
        rot(an.wuerfel ? `renderer.setRenderTarget(${ziel});` : `// renderer.setRenderTarget(${ziel});`, () => {
          an.wuerfel = !an.wuerfel;
          if (!an.wuerfel) aha("friert", AHA.friert);
        }, !an.wuerfel),
        rot(
          [
            "renderer.render(innen, innenKamera);",
            "renderer.render(aussen, blick); // sich selbst",
            "renderer.render(aussen, blick);",
          ][tunnel],
          () => {
            tunnel = (tunnel + 1) % 3;
            if (tunnel === 1) setTimeout(() => aha("schleife", AHA.schleife), 1500);
            if (tunnel === 2) setTimeout(() => aha("tunnel", AHA.tunnel), 1500);
          }
        ),
      ];
      if (tunnel === 2) z.push("wuerfel.material.map = lesen.texture;", "[lesen, schreiben] = [schreiben, lesen];");
      z.push("renderer.setRenderTarget(null);", "renderer.render(aussen, kamera);");
      return z;
    },
  },
  portal: {
    schritt: "Klick auf die rote Zeile. Tipp aufs Fenster, um hindurchzugehen.",
    hinweis: "Ziehen: herumgehen · Tippen aufs Fenster: hindurch",
    kamera: [1.6, 0.4, 6.8],
    zeilen() {
      const dort = hier === "A" ? "innen" : "aussen";
      return [
        rot(an.portal ? "portalKamera.copy(kamera);" : "// portalKamera.copy(kamera);", () => {
          an.portal = !an.portal;
          if (!an.portal) aha("plakat", AHA.plakat);
        }, !an.portal),
        "renderer.setRenderTarget(rtB);",
        `renderer.render(${dort}, portalKamera);`,
        "",
        "// im Shader der Fläche:",
        "vec2 uv = gl_FragCoord.xy / uBildschirm;",
        "",
        "cubeKamera.update(renderer, innen); // Chrom",
      ];
    },
  },
  uebergang: {
    schritt: "Tipp in die Szene. Dann klick die roten Zeilen aus und tipp noch mal.",
    hinweis: "Tippen: die andere Welt läuft von dort aus ein",
    kamera: [4.2, 2.6, 6.2],
    zeilen() {
      return [
        rot(an.rauschen ? "kante = d + rauschen(uv * 5.0) * 0.35;" : "kante = d; // + rauschen(uv * 5.0) * 0.35", () => {
          an.rauschen = !an.rauschen;
          if (!an.rauschen) aha("kante", AHA.kante);
        }, !an.rauschen),
        "maske = 1.0 - smoothstep(r - w, r + w, kante);",
        rot(an.brechung ? "schub = -richtung * band * 0.045;" : "schub = vec2(0.0); // keine Brechung", () => {
          an.brechung = !an.brechung;
          if (!an.brechung) aha("brechung", AHA.brechung);
        }, !an.brechung),
        "farbe = mix(gebrochen(weltA, uv, schub),",
        "            gebrochen(weltB, uv, schub), maske);",
      ];
    },
  },
};

const codeEl = document.querySelector("#code");
function zeichneCode() {
  codeEl.innerHTML = "";
  for (const z of MODI[modus].zeilen()) {
    const s = document.createElement("span");
    if (typeof z === "string") {
      s.className = "z";
      s.textContent = z || " ";
    } else {
      s.className = "z mark" + (z.aus ? " aus" : "");
      s.textContent = z.text;
      s.addEventListener("click", () => {
        z.klick();
        zeichneCode();
      });
    }
    codeEl.append(s);
  }
}

/* ================= Modus wechseln ================= */
function grenzen() {
  controls.minDistance = 4;
  controls.maxDistance = 20;
  if (modus === "portal") {
    controls.minAzimuthAngle = hier === "A" ? -1.0 : Math.PI - 1.0;
    controls.maxAzimuthAngle = hier === "A" ? 1.0 : -Math.PI + 1.0;
    controls.minPolarAngle = 1.1;
    controls.maxPolarAngle = 1.9;
  } else {
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI;
  }
}

let chromTimer = null;
function setzeModus(neu) {
  modus = neu;
  const m = MODI[neu];
  document.querySelectorAll(".modi button").forEach((b) => b.classList.toggle("an", b.dataset.modus === neu));
  document.querySelector("#regler").hidden = neu !== "wuerfel";
  document.querySelector("#zurScroll").hidden = neu !== "uebergang";
  document.querySelector("#schritt").textContent = m.schritt;
  document.querySelector("#hinweis").textContent = m.hinweis;

  // Portal immer in Welt A zurücksetzen
  flug = null;
  hier = "A";
  aussen.add(portalGruppe);
  kamera.near = 0.1;
  kamera.updateProjectionMatrix();
  controls.enabled = true;

  W.wuerfelGruppe.visible = neu !== "portal";
  portalGruppe.visible = W.s2.visible = W.chromGruppe.visible = neu === "portal";

  // Welt B im Portal hinter die Fläche schieben, sonst um die Mitte
  W.welle.position.z = neu === "portal" ? -4.2 : 0;
  W.welle.scale.setScalar(neu === "portal" ? 0.55 : 1);
  innen.fog.near = neu === "wuerfel" ? 4 : 6;
  innen.fog.far = neu === "wuerfel" ? 13 : 24;

  kamera.position.set(...m.kamera).multiplyScalar(abstand());
  controls.target.set(0, 0, 0);
  grenzen();
  controls.update();

  if (neu === "uebergang") {
    aktuell = "A";
    welle = null;
    mischStoff.uniforms.uFortschritt.value = 0;
    mischStoff.uniforms.uVon.value = W.rtA.texture;
    mischStoff.uniforms.uNach.value = W.rtB.texture;
  }
  clearTimeout(chromTimer);
  if (neu === "portal") chromTimer = setTimeout(() => modus === "portal" && aha("chrom", AHA.chrom), 6000);
  // nur die Ahas des aktuellen Modus zeigen
  ahaListe.querySelectorAll("li").forEach((li) => (li.hidden = li.dataset.modus !== neu));
  zeichneCode();
}
document.querySelectorAll(".modi button").forEach((b) => b.addEventListener("click", () => setzeModus(b.dataset.modus)));
document.querySelector("#zurScroll").addEventListener("click", () => (window.location.href = "./scroll.html"));

/* ================= Würfel: Auflösung ================= */
const groesse = document.querySelector("#groesse");
groesse.addEventListener("input", () => {
  const n = 2 ** Number(groesse.value);
  W.rt.setSize(n, n);
  W.rtPing.setSize(n, n);
  W.rtPong.setSize(n, n);
  document.querySelector("#aufl").textContent = n;
  document.querySelector("#aufl2").textContent = n;
  if (n <= 32) aha("klein", AHA.klein);
});

/* ================= Portal: hindurchgehen ================= */
controls.addEventListener("start", () => {
  if (modus === "portal" && an.portal) setTimeout(() => aha("loch", AHA.loch), 1200);
});

function fliegen() {
  const s = hier === "A" ? 1 : -1; // in welche Richtung geht es durch?
  const punkte = [
    kamera.position.clone(),
    new THREE.Vector3(0, 0.1, 2.4 * s),
    new THREE.Vector3(0, 0.1, -1.0 * s),
    new THREE.Vector3(1.6 * s, 0.2, -4.2 * s),
    new THREE.Vector3(0.9 * s, 0.35, -6.8 * s).multiplyScalar(abstand()),
  ];
  flug = {
    start: uhr.getElapsed(),
    dauer: 3.4,
    kurve: new THREE.CatmullRomCurve3(punkte),
    ziel: new THREE.Vector3(0, 0.1, -9 * s), // dorthin schaut man beim Durchgehen
    von: hier,
  };
  controls.enabled = false;
  kamera.near = 0.01; // sonst schneidet die Kamera das Portal ab, kurz bevor sie hindurch ist
  kamera.updateProjectionMatrix();
}

function tauschen() {
  hier = hier === "A" ? "B" : "A";
  (hier === "A" ? aussen : innen).add(portalGruppe);
  aha("hindurch", AHA.hindurch);
  zeichneCode();
}

const blickPunkt = new THREE.Vector3();
const nullPunkt = new THREE.Vector3();
function fliegeWeiter(t) {
  const x = Math.min((t - flug.start) / flug.dauer, 1);
  const e = sanft(x);
  kamera.position.copy(flug.kurve.getPointAt(e));
  // erst nach vorn durchs Portal schauen, am Ende zurück aufs Portal
  if (e < 0.5) blickPunkt.lerpVectors(nullPunkt, flug.ziel, glatt(Math.min(e / 0.35, 1)));
  else blickPunkt.lerpVectors(flug.ziel, nullPunkt, glatt(Math.max((e - 0.6) / 0.4, 0)));
  kamera.lookAt(blickPunkt);

  // durch die Fläche? Dann tauschen die Welten ihre Rollen
  const s = flug.von === "A" ? 1 : -1;
  if (hier === flug.von && kamera.position.z * s < 0) tauschen();

  if (x >= 1) {
    flug = null;
    kamera.near = 0.1;
    kamera.updateProjectionMatrix();
    controls.target.set(0, 0, 0);
    grenzen();
    controls.enabled = true;
    controls.update();
  }
}

/* ================= Tippen ================= */
const raycaster = new THREE.Raycaster();
let runter = null;
canvas.addEventListener("pointerdown", (e) => (runter = { x: e.clientX, y: e.clientY }));
canvas.addEventListener("pointerup", (e) => {
  if (!runter || Math.hypot(e.clientX - runter.x, e.clientY - runter.y) > 6) return; // war ein Ziehen
  const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);

  if (modus === "portal" && !flug) {
    raycaster.setFromCamera(ndc, kamera);
    if (raycaster.intersectObject(W.portal).length) fliegen();
  }

  if (modus === "uebergang" && !welle) {
    const u = mischStoff.uniforms;
    const mx = e.clientX / window.innerWidth, my = 1 - e.clientY / window.innerHeight;
    u.uMitte.value.set(mx, my);
    u.uReichweite.value = W.reichweite(mx, my);
    u.uVon.value = aktuell === "A" ? W.rtA.texture : W.rtB.texture;
    u.uNach.value = aktuell === "A" ? W.rtB.texture : W.rtA.texture;
    u.uFortschritt.value = 0;
    welle = { start: uhr.getElapsed() };
  }
});

/* ================= Schleife ================= */
const uhr = new THREE.Timer();

function frame() {
  uhr.update();
  const t = uhr.getElapsed();
  W.bewege(t);
  if (flug) fliegeWeiter(t);
  else controls.update();

  if (modus === "wuerfel") {
    if (tunnel === 0) {
      wuerfel.material.map = W.rt.texture;
      if (an.wuerfel) renderer.setRenderTarget(W.rt);
      renderer.render(innen, W.innenKamera);
    } else if (tunnel === 1) {
      // ein einziges Target: lesen und schreiben zugleich, das verweigert die GPU
      wuerfel.material.map = W.rt.texture;
      if (an.wuerfel) renderer.setRenderTarget(W.rt);
      renderer.render(aussen, W.blick);
    } else {
      // Ping-Pong: das alte Bild lesen, das neue schreiben, dann tauschen
      wuerfel.material.map = lesen.texture;
      if (an.wuerfel) renderer.setRenderTarget(schreiben);
      renderer.render(aussen, W.blick);
      [lesen, schreiben] = [schreiben, lesen];
    }
    renderer.setRenderTarget(null);
    renderer.render(aussen, kamera);
  }

  if (modus === "portal") {
    // die Chromkugel in Welt A sieht Welt B
    W.cubeKamera.position.copy(W.chrom.position);
    W.cubeKamera.update(renderer, innen);

    const hierSzene = hier === "A" ? aussen : innen;
    const dortSzene = hier === "A" ? innen : aussen;
    if (an.portal) portalKamera.copy(kamera);
    renderer.setRenderTarget(W.rtB);
    renderer.render(dortSzene, portalKamera);
    renderer.setRenderTarget(null);
    renderer.render(hierSzene, kamera);
  }

  if (modus === "uebergang") {
    wuerfel.material.map = W.rt.texture;
    renderer.setRenderTarget(W.rt);
    renderer.render(innen, W.innenKamera);
    // beide Welten laufen, jede in ihr eigenes Bild
    renderer.setRenderTarget(W.rtA);
    renderer.render(aussen, kamera);
    renderer.setRenderTarget(W.rtB);
    renderer.render(innen, kamera);
    renderer.setRenderTarget(null);

    const u = mischStoff.uniforms;
    u.uZeit.value = t;
    u.uRauschen.value = an.rauschen ? 1 : 0;
    u.uBrechung.value = an.brechung ? 1 : 0;
    if (welle) {
      const x = Math.min((t - welle.start) / DAUER, 1);
      u.uFortschritt.value = sanft(x);
      if (x >= 1) {
        welle = null;
        aktuell = aktuell === "A" ? "B" : "A";
        aha("weiter", AHA.weiter);
      }
    }
    renderer.render(W.quadSzene, W.quadKamera);
  }

  requestAnimationFrame(frame);
}

setzeModus("wuerfel");
frame();

window.addEventListener("resize", () => {
  kamera.aspect = window.innerWidth / window.innerHeight;
  kamera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  W.groesse();
});
