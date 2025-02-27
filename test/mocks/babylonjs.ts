// Mock minimal BabylonJS functionality needed for tests
export class Engine {
  constructor() {}
  runRenderLoop() {}
  resize() {}
}

export class Scene {
  constructor() {}
  render() {}
}

export class Vector3 {
  constructor(x: number, y: number, z: number) {}
}

export class Color3 {
  constructor(r: number, g: number, b: number) {}
}

export class StandardMaterial {
  constructor() {}
}

export class MeshBuilder {
  static CreateSphere() {
    return {
      position: new Vector3(0, 0, 0),
      material: new StandardMaterial(),
    };
  }
  static CreateBox() {
    return {
      position: new Vector3(0, 0, 0),
      material: new StandardMaterial(),
    };
  }
}

export class ArcRotateCamera {
  constructor() {}
  setTarget() {}
}

export class HemisphericLight {
  constructor() {}
} 