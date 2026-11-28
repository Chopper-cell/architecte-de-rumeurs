/*
 * Post-production temps réel (VFX).
 * La scène est rendue en HDR dans une cible flottante, puis traitée en plusieurs passes :
 * bloom multi-niveaux, flare anamorphique, rayons crépusculaires, profondeur de champ,
 * aberration chromatique, tone mapping ACES, étalonnage (contraste, saturation,
 * teintes des ombres et des hautes lumières), vignettage et grain argentique.
 */
(function (racine) {
  'use strict';

  const VERTEX = `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

  // Extraction des hautes lumières avec seuil doux, en sous-échantillonnant (4 prises).
  const SEUIL = `
    uniform sampler2D tSource; uniform vec2 texel; uniform float seuil; uniform float genou;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tSource, vUv + texel * vec2(-0.5, -0.5)).rgb
             + texture2D(tSource, vUv + texel * vec2( 0.5, -0.5)).rgb
             + texture2D(tSource, vUv + texel * vec2(-0.5,  0.5)).rgb
             + texture2D(tSource, vUv + texel * vec2( 0.5,  0.5)).rgb;
      c = min(c * 0.25, vec3(30.0));
      if (seuil < 0.0) { gl_FragColor = vec4(c, 1.0); return; }
      float l = max(c.r, max(c.g, c.b));
      float r = clamp(l - seuil + genou, 0.0, 2.0 * genou);
      r = r * r / (4.0 * genou + 1e-4);
      gl_FragColor = vec4(c * max(r, l - seuil) / max(l, 1e-4), 1.0);
    }`;

  // Flou gaussien séparable à 9 prises.
  const FLOU = `
    uniform sampler2D tSource; uniform vec2 direction; varying vec2 vUv;
    void main() {
      vec3 s = texture2D(tSource, vUv).rgb * 0.2270270;
      s += texture2D(tSource, vUv + direction * 1.3846154).rgb * 0.3162162;
      s += texture2D(tSource, vUv - direction * 1.3846154).rgb * 0.3162162;
      s += texture2D(tSource, vUv + direction * 3.2307692).rgb * 0.0702703;
      s += texture2D(tSource, vUv - direction * 3.2307692).rgb * 0.0702703;
      gl_FragColor = vec4(s, 1.0);
    }`;

  const FINAL = `
    uniform sampler2D tScene; uniform sampler2D tProfondeur; uniform sampler2D tFlou;
    uniform sampler2D tB1; uniform sampler2D tB2; uniform sampler2D tB3; uniform sampler2D tTrainee;
    uniform float proche; uniform float lointain; uniform float focus; uniform float ouverture;
    uniform float exposition; uniform float bloom; uniform float trainee; uniform vec3 teinteTrainee;
    uniform vec2 soleil; uniform float rayons; uniform vec3 teinteRayons;
    uniform float aberration; uniform float vignette; uniform float grain; uniform float temps;
    uniform float saturation; uniform float contraste; uniform vec3 ombres; uniform vec3 lumieres;
    uniform vec2 resolution;
    varying vec2 vUv;

    float distanceVue(float d) {
      float z = d * 2.0 - 1.0;
      return (2.0 * proche * lointain) / (lointain + proche - z * (lointain - proche));
    }

    vec3 aces(vec3 x) {
      return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    }

    vec3 versSRGB(vec3 c) {
      return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    }

    float hasard(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

    void main() {
      vec2 centre = vUv - 0.5;
      // Aberration chromatique radiale.
      vec2 decalage = centre * aberration * dot(centre, centre) * 4.0;
      vec3 net = vec3(texture2D(tScene, vUv + decalage).r, texture2D(tScene, vUv).g, texture2D(tScene, vUv - decalage).b);

      // Profondeur de champ : on mélange l'image nette et l'image floue selon le cercle de confusion.
      float d = distanceVue(texture2D(tProfondeur, vUv).r);
      float coc = clamp(abs(d - focus) / max(d, 0.1) * ouverture, 0.0, 1.0);
      vec3 couleur = mix(net, texture2D(tFlou, vUv).rgb, smoothstep(0.0, 1.0, coc));

      // Bloom et flare anamorphique.
      vec3 b = texture2D(tB1, vUv).rgb * 0.5 + texture2D(tB2, vUv).rgb * 0.8 + texture2D(tB3, vUv).rgb * 1.1;
      couleur += b * bloom;
      couleur += texture2D(tTrainee, vUv).rgb * teinteTrainee * trainee;

      // Rayons crépusculaires : flou radial des hautes lumières vers le soleil.
      if (rayons > 0.0) {
        vec2 pas = (vUv - soleil) / 28.0;
        vec2 p = vUv;
        float poids = 1.0;
        vec3 somme = vec3(0.0);
        for (int i = 0; i < 28; i++) {
          p -= pas;
          somme += texture2D(tB1, p).rgb * poids;
          poids *= 0.95;
        }
        couleur += somme / 28.0 * rayons * teinteRayons;
      }

      couleur = aces(couleur * exposition);

      // Étalonnage.
      float l = dot(couleur, vec3(0.2126, 0.7152, 0.0722));
      couleur = mix(vec3(l), couleur, saturation);
      couleur = (couleur - 0.5) * contraste + 0.5;
      couleur += ombres * pow(1.0 - clamp(l, 0.0, 1.0), 2.0) * 0.12;
      couleur += lumieres * pow(clamp(l, 0.0, 1.0), 2.0) * 0.12;
      couleur = clamp(couleur, 0.0, 1.0);

      couleur = versSRGB(couleur);
      couleur *= 1.0 - vignette * smoothstep(0.25, 0.85, length(centre * vec2(resolution.x / resolution.y, 1.0)) * 0.9);
      couleur += (hasard(vUv * resolution + fract(temps * 7.31) * 100.0) - 0.5) * grain;
      gl_FragColor = vec4(couleur, 1.0);
    }`;

  function creerPostProd(THREE, renderer, largeur, hauteur) {
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    quad.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(quad);

    const materiau = (fragment, uniforms) => new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: fragment, uniforms, depthTest: false, depthWrite: false
    });

    const mSeuil = materiau(SEUIL, { tSource: { value: null }, texel: { value: new THREE.Vector2() }, seuil: { value: 1 }, genou: { value: 0.5 } });
    const mFlou = materiau(FLOU, { tSource: { value: null }, direction: { value: new THREE.Vector2() } });
    const uFinal = {
      tScene: { value: null }, tProfondeur: { value: null }, tFlou: { value: null },
      tB1: { value: null }, tB2: { value: null }, tB3: { value: null }, tTrainee: { value: null },
      proche: { value: 0.1 }, lointain: { value: 200 }, focus: { value: 5 }, ouverture: { value: 0 },
      exposition: { value: 1 }, bloom: { value: 0.6 }, trainee: { value: 0.3 }, teinteTrainee: { value: new THREE.Color(0.55, 0.7, 1) },
      soleil: { value: new THREE.Vector2(0.5, 0.5) }, rayons: { value: 0 }, teinteRayons: { value: new THREE.Color(1, 0.9, 0.7) },
      aberration: { value: 0.002 }, vignette: { value: 0.35 }, grain: { value: 0.04 }, temps: { value: 0 },
      saturation: { value: 1 }, contraste: { value: 1 }, ombres: { value: new THREE.Color(0, 0, 0) }, lumieres: { value: new THREE.Color(0, 0, 0) },
      resolution: { value: new THREE.Vector2(largeur, hauteur) }
    };
    const mFinal = materiau(FINAL, uFinal);

    let cibles = null;

    function cible(l, h, options = {}) {
      return new THREE.WebGLRenderTarget(Math.max(1, l), Math.max(1, h), {
        type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...options
      });
    }

    function construire(l, h) {
      if (cibles) Object.values(cibles).forEach(c => { if (c.depthTexture) c.depthTexture.dispose(); c.dispose(); });
      const profondeur = new THREE.DepthTexture(l, h);
      profondeur.type = THREE.UnsignedIntType;
      cibles = {
        scene: cible(l, h, { samples: 4, depthTexture: profondeur }),
        demi: cible(l >> 1, h >> 1), demiB: cible(l >> 1, h >> 1),
        quart: cible(l >> 2, h >> 2), quartB: cible(l >> 2, h >> 2),
        huitieme: cible(l >> 3, h >> 3), huitiemeB: cible(l >> 3, h >> 3),
        trainee: cible(l >> 2, h >> 3), traineeB: cible(l >> 2, h >> 3),
        flou: cible(l >> 1, h >> 1), flouB: cible(l >> 1, h >> 1)
      };
      uFinal.resolution.value.set(l, h);
    }

    function passe(m, sortie) {
      quad.material = m;
      renderer.setRenderTarget(sortie);
      renderer.render(scene, camera);
    }

    function extraire(source, sortie, seuil) {
      mSeuil.uniforms.tSource.value = source.texture;
      mSeuil.uniforms.texel.value.set(1 / source.width, 1 / source.height);
      mSeuil.uniforms.seuil.value = seuil;
      passe(mSeuil, sortie);
    }

    function flouter(a, b, etalement = 1, vertical = true) {
      mFlou.uniforms.tSource.value = a.texture;
      mFlou.uniforms.direction.value.set(etalement / a.width, 0);
      passe(mFlou, b);
      if (!vertical) { mFlou.uniforms.tSource.value = b.texture; mFlou.uniforms.direction.value.set(etalement * 2 / a.width, 0); passe(mFlou, a); return; }
      mFlou.uniforms.tSource.value = b.texture;
      mFlou.uniforms.direction.value.set(0, etalement / a.height);
      passe(mFlou, a);
    }

    construire(largeur, hauteur);

    return {
      redimensionner(l, h) { construire(l, h); },

      // params : voir stage.js (calculés à partir de l'éclairage, du plan et de l'émotion).
      rendre(scene3d, camera3d, params) {
        const c = cibles;
        renderer.setRenderTarget(c.scene);
        renderer.clear();
        renderer.render(scene3d, camera3d);

        // Bloom sur trois niveaux.
        extraire(c.scene, c.demi, params.seuil);
        flouter(c.demi, c.demiB, 1);
        extraire(c.demi, c.quart, -1);
        flouter(c.quart, c.quartB, 1.5);
        extraire(c.quart, c.huitieme, -1);
        flouter(c.huitieme, c.huitiemeB, 2);
        // Flare anamorphique : flou horizontal très étiré des hautes lumières.
        extraire(c.quart, c.trainee, -1);
        flouter(c.trainee, c.traineeB, 4, false);
        flouter(c.trainee, c.traineeB, 9, false);
        // Image floue servant à la profondeur de champ.
        extraire(c.scene, c.flou, -1);
        flouter(c.flou, c.flouB, 1.6);
        flouter(c.flou, c.flouB, 3.2);

        uFinal.tScene.value = c.scene.texture;
        uFinal.tProfondeur.value = c.scene.depthTexture;
        uFinal.tFlou.value = c.flou.texture;
        uFinal.tB1.value = c.demi.texture; uFinal.tB2.value = c.quart.texture; uFinal.tB3.value = c.huitieme.texture;
        uFinal.tTrainee.value = c.trainee.texture;
        uFinal.proche.value = camera3d.near; uFinal.lointain.value = camera3d.far;
        for (const cle of ['focus', 'ouverture', 'exposition', 'bloom', 'trainee', 'rayons', 'aberration', 'vignette', 'grain', 'temps', 'saturation', 'contraste']) {
          if (params[cle] !== undefined) uFinal[cle].value = params[cle];
        }
        uFinal.soleil.value.copy(params.soleil);
        uFinal.teinteRayons.value.copy(params.teinteRayons);
        uFinal.teinteTrainee.value.copy(params.teinteTrainee);
        uFinal.ombres.value.copy(params.ombres);
        uFinal.lumieres.value.copy(params.lumieres);
        passe(mFinal, null);
      }
    };
  }

  racine.VFX = { creerPostProd };
})(typeof self !== 'undefined' ? self : this);
