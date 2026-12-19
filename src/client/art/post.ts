// Antialiasing per quality (rich-house-art D8): none on Low, FXAA on Medium (one post pass), MSAA
// on High (multisampled drawing buffer, chosen when the renderer is created).
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { FXAAShader } from "three/examples/jsm/shaders/FXAAShader.js";

export class Fxaa {
  readonly composer: EffectComposer;
  private pass: ShaderPass;
  private render: RenderPass;
  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
  ) {
    this.composer = new EffectComposer(renderer);
    this.render = new RenderPass(scene, camera);
    this.pass = new ShaderPass(FXAAShader);
    this.composer.addPass(this.render);
    this.composer.addPass(this.pass);
    this.composer.addPass(new OutputPass());
    this.resize();
  }
  setScene(scene: THREE.Scene): void {
    this.render.scene = scene;
  }
  resize(): void {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const pr = this.renderer.getPixelRatio();
    this.composer.setPixelRatio(pr);
    this.composer.setSize(size.x / pr, size.y / pr);
    (this.pass.material.uniforms["resolution"]!.value as THREE.Vector2).set(1 / size.x, 1 / size.y);
  }
  draw(): void {
    this.composer.render();
  }
  dispose(): void {
    this.composer.dispose();
  }
}
