// Pictures over the heads: words, and the eye of whoever lit the third match.
import * as THREE from 'three';

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Sprites share one geometry inside three.js and player models share theirs per team: neither may be disposed with one object.
export const dispose = obj => obj.traverse(o => { o.skeleton?.dispose(); if (o.userData.shared) return; if (!o.isSprite) o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });

// Words over somebody's head (seen through walls).
export function bubble(text, color, wide = 1) {            // wide: a longer line needs a longer bubble
  const w = 384 * wide, map = canvasTexture(w, 80, g => {
    g.fillStyle = 'rgba(245,230,196,0.95)'; g.strokeStyle = '#3a2212'; g.lineWidth = 5; g.beginPath(); g.roundRect(4, 4, w - 8, 72, 22); g.fill(); g.stroke();
    g.font = 'bold 40px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, w / 2, 42, w - 30);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, toneMapped: false })); s.scale.set(1.5 * wide, 0.32, 1); s.position.y = 2.7; return s;
}

// Over the head of whoever lit the third match: an eye that walls do not hide.
const eyeTexture = () => canvasTexture(64, 64, g => {
  g.fillStyle = '#ff3b2f'; g.strokeStyle = '#2a0a00'; g.lineWidth = 5; g.beginPath();
  g.moveTo(4, 32); g.quadraticCurveTo(32, 2, 60, 32); g.quadraticCurveTo(32, 62, 4, 32); g.fill(); g.stroke();
  g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(32, 32, 9, 0, Math.PI * 2); g.fill();
});

export function createSigns({ players, now }) {
  const eyeMap = eyeTexture();
  const bubbles = new Map(), reveals = new Map();        // one of each per player
  const removeBubble = id => { const b = bubbles.get(id); if (b) { b.sprite.removeFromParent(); dispose(b.sprite); bubbles.delete(id); } };
  const removeReveal = id => { const r = reveals.get(id); if (r) { r.sprite.removeFromParent(); r.sprite.material.dispose(); reveals.delete(id); } };
  return {
    say(id, text) {
      removeBubble(id);
      const model = players.get(id); if (!model) return;
      const sprite = bubble(text, '#3a2212'); sprite.renderOrder = 11; model.add(sprite); bubbles.set(id, { sprite, until: now() + 2.5 });
    },
    // A bubble on any object (the horses say things too), under its own key.
    speak(key, parent, text, { wide = 1, seconds = 2.5, lift = 0 } = {}) {
      removeBubble(key);
      const sprite = bubble(text, '#3a2212', wide); sprite.renderOrder = 11; sprite.position.y += lift; parent.add(sprite); bubbles.set(key, { sprite, until: now() + seconds });
    },
    reveal(id, seconds) {
      removeReveal(id);
      const model = players.get(id); if (!model) return;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeMap, depthTest: false, sizeAttenuation: false, toneMapped: false }));
      sprite.scale.set(0.06, 0.06, 1); sprite.position.y = 1.3; sprite.renderOrder = 12; sprite.userData.shared = true;
      model.add(sprite); reveals.set(id, { sprite, until: now() + seconds });
    },
    // Unlike say(): walls hide this one, or a cough would show the enemy where you are.
    cough(id, text) {
      const model = players.get(id); if (!model) return;
      removeBubble(id);
      const sprite = bubble(text, '#3a2212'); sprite.material.depthTest = true; model.add(sprite); bubbles.set(id, { sprite, until: now() + 2 });
    },
    counts: () => ({ bubbles: bubbles.size, reveals: reveals.size }),
    update() {
      const t = now();
      for (const [id, b] of bubbles) if (t >= b.until) removeBubble(id);
      for (const [id, r] of reveals) if (t >= r.until) removeReveal(id);
    },
  };
}
