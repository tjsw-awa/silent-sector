// BlueSea 2D · tiny asset loader (JSON / image / text) with progress callback.
export class AssetLoader {
  constructor(baseUrl = './') {
    this.baseUrl = baseUrl;
    this.images = new Map();
    this.json = new Map();
    this.text = new Map();
  }

  resolve(url) {
    if (/^(https?:|data:|blob:)/.test(url)) return url;
    return this.baseUrl.replace(/\/$/, '') + '/' + url.replace(/^\//, '');
  }

  async loadJSON(url) {
    const res = await fetch(this.resolve(url));
    if (!res.ok) throw new Error(`Failed to load JSON ${url}: ${res.status}`);
    const data = await res.json();
    this.json.set(url, data);
    return data;
  }

  async loadText(url) {
    const res = await fetch(this.resolve(url));
    if (!res.ok) throw new Error(`Failed to load text ${url}: ${res.status}`);
    const data = await res.text();
    this.text.set(url, data);
    return data;
  }

  loadImage(url) {
    if (this.images.has(url)) return Promise.resolve(this.images.get(url));
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.images.set(url, img);
        resolve(img);
      };
      img.onerror = () => reject(new Error(`Failed to load image ${url}`));
      img.src = this.resolve(url);
    });
  }

  /** manifest: { json: { key: url }, images: { key: url }, text: { key: url } } */
  async loadAll(manifest, onProgress = null) {
    const jobs = [];
    const total = Object.values(manifest).reduce((n, group) => n + Object.keys(group || {}).length, 0);
    let done = 0;
    const tick = () => {
      done += 1;
      if (onProgress) onProgress(done / Math.max(1, total));
    };
    const out = { json: {}, images: {}, text: {} };
    for (const [key, url] of Object.entries(manifest.json || {})) {
      jobs.push(this.loadJSON(url).then(v => { out.json[key] = v; tick(); }));
    }
    for (const [key, url] of Object.entries(manifest.images || {})) {
      jobs.push(this.loadImage(url).then(v => { out.images[key] = v; tick(); }));
    }
    for (const [key, url] of Object.entries(manifest.text || {})) {
      jobs.push(this.loadText(url).then(v => { out.text[key] = v; tick(); }));
    }
    await Promise.all(jobs);
    return out;
  }
}
