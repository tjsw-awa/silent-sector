// BlueSea 2D · scene manager. Scenes may implement enter(data), exit(), update(dt), render(alpha, renderer).
export class SceneManager {
  constructor() {
    this.scenes = new Map();
    this.current = null;
    this.currentName = '';
  }

  add(name, scene) {
    this.scenes.set(name, scene);
    return this;
  }

  switchTo(name, data = null) {
    const next = this.scenes.get(name);
    if (!next) throw new Error(`Scene not found: ${name}`);
    if (this.current?.exit) this.current.exit();
    this.current = next;
    this.currentName = name;
    if (next.enter) next.enter(data);
    return next;
  }

  update(dt) {
    if (this.current?.update) this.current.update(dt);
  }

  render(alpha, renderer, dt = 0) {
    if (this.current?.render) this.current.render(alpha, renderer, dt);
  }
}
