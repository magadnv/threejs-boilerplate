// Studie 23 · die beiden Welten, ihre Render Targets und die Shader.
// Wird von der Studie (script.js) und der Scroll-Seite (scroll.js) benutzt.
import * as THREE from "three";

export function erstelleWelten(renderer) {
  const voll = renderer.getDrawingBufferSize(new THREE.Vector2());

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

  // Boden, damit hinter dem Portal ein Raum entsteht
  const boden = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({ color: "#8fdade", roughness: 0.9 })
  );
  boden.rotation.x = -Math.PI / 2;
  boden.position.y = -2.9;
  welle.add(boden);

  const kugelForm = new THREE.SphereGeometry(1, 48, 32);
  const kugelStoff = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35 });
  const kugeln = [];
  for (let i = 0; i < 44; i++) {
    const k = new THREE.Mesh(kugelForm, kugelStoff);
    k.scale.setScalar(0.15 + Math.random() * 0.45);
    let x = (Math.random() - 0.5) * 9;
    // eine freie Gasse in der Mitte, damit die Kamera durchs Portal fliegen kann
    if (Math.abs(x) < 1.4) x += Math.sign(x || 1) * 1.4;
    k.userData = {
      x,
      y: (Math.random() - 0.5) * 5,
      z: (Math.random() - 0.5) * 9,
      tempo: 0.2 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
    };
    welle.add(k);
    kugeln.push(k);
  }

  /* ================= Render Targets ================= */
  const rt = new THREE.WebGLRenderTarget(512, 512); // Würfel
  const rtPing = new THREE.WebGLRenderTarget(512, 512); // Tunnel: lesen
  const rtPong = new THREE.WebGLRenderTarget(512, 512); // Tunnel: schreiben
  const rtA = new THREE.WebGLRenderTarget(voll.x, voll.y); // Welt A in Bildschirmgröße
  const rtB = new THREE.WebGLRenderTarget(voll.x, voll.y); // Welt B in Bildschirmgröße

  /* ================= Welt A: der helle Raum ================= */
  const aussen = new THREE.Scene();
  aussen.background = new THREE.Color("#f3f1ec");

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
  // dunkle Kanten: im Tunnel werden daraus die verschachtelten Rahmen
  wuerfel.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(2.002, 2.002, 2.002)),
      new THREE.LineBasicMaterial({ color: "#141414" })
    )
  );
  const s1 = schattenFlaeche(4.2, 4.2);
  s1.position.y = -1.35;
  wuerfelGruppe.add(wuerfel, s1);
  aussen.add(wuerfelGruppe);

  // Blick von vorn auf den Würfel, für den Tunnel
  const blick = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  blick.position.set(0, 0.15, 5.6);
  blick.lookAt(0, 0, 0);

  // --- Portal: eine Fläche, die ein Loch in die andere Welt schneidet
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
    side: THREE.DoubleSide, // auch von der anderen Seite ein Fenster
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
  aussen.add(portalGruppe);
  const s2 = schattenFlaeche(3.6, 1.6);
  s2.position.y = -ph / 2 - 0.08;
  aussen.add(s2); // der Schatten gehört zu Welt A, auch wenn das Portal wandert

  // --- Chromkugel in Welt A, die Welt B spiegelt (CubeCamera)
  const wuerfelBild = new THREE.WebGLCubeRenderTarget(256);
  const cubeKamera = new THREE.CubeCamera(0.1, 60, wuerfelBild);
  const chrom = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 64, 48),
    new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.04, envMap: wuerfelBild.texture })
  );
  chrom.position.set(-2.1, -1.05, 1.6);
  const s3 = schattenFlaeche(1.6, 1.6);
  s3.position.set(-2.1, -1.59, 1.6);
  const chromGruppe = new THREE.Group();
  chromGruppe.add(chrom, s3);
  aussen.add(chromGruppe);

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
      uBrechung: { value: 1 },
      uSeite: { value: voll.x / voll.y },
      uZeit: { value: 0 },
      uReichweite: { value: 1.5 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uVon, uNach;
      uniform vec2 uMitte;
      uniform float uFortschritt, uRauschen, uBrechung, uSeite, uZeit, uReichweite;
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

      // Rot, Grün und Blau leicht versetzt lesen: Licht fächert an der Kante auf
      vec3 gebrochen(sampler2D bild, vec2 uv, vec2 schub) {
        return vec3(
          texture2D(bild, uv + schub).r,
          texture2D(bild, uv + schub * 1.35).g,
          texture2D(bild, uv + schub * 1.7).b
        );
      }

      void main() {
        vec2 p = (vUv - uMitte) * vec2(uSeite, 1.0);
        float d = length(p);
        float kante = d + rauschen(vUv * vec2(uSeite, 1.0) * 5.0 + uZeit * 0.15) * 0.35 * uRauschen;
        float r = uFortschritt * (uReichweite + 0.4 * uRauschen);
        float weich = 0.004 + 0.03 * uRauschen;
        float maske = 1.0 - smoothstep(r - weich, r + weich, kante);

        // Brechung: nur in einem schmalen Band an der Kante, nach außen gedrückt
        float aktiv = step(0.001, uFortschritt) * step(uFortschritt, 0.999);
        float band = exp(-pow((kante - r) / 0.07, 2.0)) * aktiv * uBrechung;
        vec2 richtung = normalize(p + 1e-5) / vec2(uSeite, 1.0);
        vec2 schub = -richtung * band * 0.045;

        vec3 a = gebrochen(uVon, vUv, schub);
        vec3 b = gebrochen(uNach, vUv, schub);
        vec3 farbe = mix(a, b, maske);
        // ein Hauch Licht auf dem Wellenkamm
        farbe += band * 0.06;
        gl_FragColor = vec4(farbe, 1.0);
        #include <colorspace_fragment>
      }`,
    depthTest: false,
    depthWrite: false,
  });
  quadSzene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mischStoff));

  /* ================= gemeinsame Helfer ================= */
  function bewege(t) {
    for (const k of kugeln) {
      const d = k.userData;
      k.position.set(d.x + Math.sin(t * d.tempo + d.phase) * 0.6, d.y + Math.sin(t * d.tempo * 1.3 + d.phase) * 0.5, d.z);
    }
    innenKamera.position.set(Math.sin(t * 0.15) * 7, 1.2, Math.cos(t * 0.15) * 7);
    innenKamera.lookAt(0, 0, 0);
    wuerfel.rotation.y = t * 0.12;
  }

  // Wie weit muss eine Welle ab Punkt m laufen, bis sie die fernste Ecke erreicht?
  function reichweite(mx, my) {
    const a = mischStoff.uniforms.uSeite.value;
    return Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => Math.hypot((x - mx) * a, y - my))) + 0.05;
  }

  function groesse() {
    const v = renderer.getDrawingBufferSize(new THREE.Vector2());
    rtA.setSize(v.x, v.y);
    rtB.setSize(v.x, v.y);
    portalStoff.uniforms.uBildschirm.value.copy(v);
    mischStoff.uniforms.uSeite.value = v.x / v.y;
  }

  return {
    innen, aussen, welle, kugeln, innenKamera,
    rt, rtPing, rtPong, rtA, rtB,
    wuerfel, wuerfelGruppe, blick,
    portal, portalGruppe, portalKamera, portalStoff, s2,
    chrom, chromGruppe, cubeKamera,
    mischStoff, quadSzene, quadKamera,
    bewege, reichweite, groesse,
  };
}
