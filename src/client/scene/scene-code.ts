// Code that Babylon would otherwise ask for piece by piece, each piece only when it is first needed and
// so behind the megabytes of models already on the way (improve-rendering D9). Imported as one part,
// before the models: the shaders of every material here and what reads the .env file and the GLBs.
import "@babylonjs/core/Materials/Textures/Loaders/envTextureLoader";
import "@babylonjs/core/Shaders/rgbdDecode.fragment";
import "@babylonjs/core/Shaders/postprocess.vertex";
import "@babylonjs/core/Shaders/pbr.vertex";
import "@babylonjs/core/Shaders/pbr.fragment";
import "@babylonjs/core/Shaders/shadowMap.vertex";
import "@babylonjs/core/Shaders/shadowMap.fragment";
import "@babylonjs/core/Shaders/depthBoxBlur.fragment";
import "@babylonjs/core/Shaders/ShadersInclude/shadowMapFragmentSoftTransparentShadow";
import "@babylonjs/core/Materials/Textures/textureProcessor";
import "@babylonjs/loaders/glTF/2.0/pbrMaterialLoadingAdapter";
import "./gltf";
