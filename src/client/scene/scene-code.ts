// Code that Babylon asks for with `import()` when it is first needed, and that every visit needs: the
// shaders of the materials here, and what reads the .env file and the GLBs. Listed here, it is part of
// the game file, and scripts/scene-code-inline.ts answers those imports from it without a request
// (improve-rendering D10). A module missing from this list still works, with a request of its own.
import "@babylonjs/core/Animations/animationGroup.pure";
import "@babylonjs/core/Materials/PBR/pbrMaterial.pure";
import "@babylonjs/core/Materials/Textures/Loaders/envTextureLoader";
import "@babylonjs/core/Materials/Textures/textureProcessor";
import "@babylonjs/core/Shaders/ShadersInclude/shadowMapFragmentSoftTransparentShadow";
import "@babylonjs/core/Shaders/depthBoxBlur.fragment";
import "@babylonjs/core/Shaders/particles.fragment";
import "@babylonjs/core/Shaders/particles.vertex";
import "@babylonjs/core/Shaders/pbr.fragment";
import "@babylonjs/core/Shaders/pbr.vertex";
import "@babylonjs/core/Shaders/postprocess.vertex";
import "@babylonjs/core/Shaders/rgbdDecode.fragment";
import "@babylonjs/core/Shaders/shadowMap.fragment";
import "@babylonjs/core/Shaders/shadowMap.vertex";
import "@babylonjs/loaders/glTF/2.0/glTFLoaderAnimation.pure";
import "@babylonjs/loaders/glTF/2.0/pbrMaterialLoadingAdapter";
