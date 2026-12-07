
import {
  AgXToneMapping, DirectionalLight, Group, OrthographicCamera,
  PMREMGenerator, Scene, TextureLoader, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export async function makeCutViewer(canvas, frame, onFallback) {
  const renderer = new WebGLRenderer({
    canvas, alpha: true, antialias: true, powerPreference: 'low-power',
  });
  const scene = new Scene();
  const camera = new OrthographicCamera(-2.075, 2.075, 2.075, -2.075, .1, 25);
  camera.position.set(4.25, 3.30, 8);
  camera.lookAt(0, -.025, -.03);
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = 1.2;

  renderer.setClearColor(0, 0);

  let reflections;
  scene.environmentIntensity = .97;
  scene.environmentRotation.y = -.28;
  for (const [color, strength, location] of [
    [0xffe6ce, .7, [-3.6, 4.1, 4.4]],
    [0xe8efff, .8, [3, 3.8, -4.5]],
    [0xffffff, .28, [3.1, -.3, 5]],
  ]) {
    const light = new DirectionalLight(color, strength);
    light.position.set(...location);
    scene.add(light);
  }

  const stand = new Group();
  scene.add(stand);
  const textures = new Set();

  function dispose() {
    scene.traverse(object => {
      object.geometry?.dispose();
      if (!object.material) return;
      for (const material of [].concat(object.material)) {
        for (const value of Object.values(material)) {
          if (value?.isTexture) textures.add(value);
        }
        material.dispose();
      }
    });
    for (const texture of textures) texture.dispose();
    reflections?.dispose();
    renderer.dispose();
  }

  let model;
  let front;
  let rear;
  let shuttle;
  try {
    const url = file => new URL('./' + file, import.meta.url).href;
    // Размер фактуры зависит от экрана. На телефоне та же геометрия загружается с меньшими картами.
    const textureSize = matchMedia('(min-width: 760px) and (pointer: fine)').matches
      && renderer.capabilities.maxTextureSize >= 4096 ? 4096 : 1024;
    const loader = new TextureLoader();
    const track = texture => {
      textures.add(texture);
      return texture;
    };
    const results = await Promise.allSettled([
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url('cut.glb?v=3')),
      new HDRLoader().loadAsync(url('studio-512.hdr')).then(track),
      loader.loadAsync(url('cut-normal-' + textureSize + '.webp?v=2')).then(track),
      loader.loadAsync(url('cut-roughness-' + textureSize + '.webp?v=2')).then(track),
    ]);
    model = results[0].value?.scene;
    if (model) stand.add(model);
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
    }
    const [, { value: studio }, { value: normal }, { value: roughness }] = results;
    normal.flipY = roughness.flipY = false;
    normal.anisotropy = roughness.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    normal.needsUpdate = roughness.needsUpdate = true;

    const generator = new PMREMGenerator(renderer);
    try {
      reflections = generator.fromEquirectangular(studio);
      scene.environment = reflections.texture;
    } finally {
      generator.dispose();
      studio.dispose();
      textures.delete(studio);
    }
    front = model.getObjectByName('Aluminium');
    rear = model.getObjectByName('Enamel');
    shuttle = model.getObjectByName('Shuttle');
    if (!front || !rear || !shuttle || renderer.getContext().isContextLost()) {
      throw new Error('В сцене отсутствуют детали или потерян контекст WebGL');
    }
    model.traverse(({ material }) => {
      if (material?.name === 'Optical glass') {
        // Transmission использует толщину оптической пластины и преломляет корпус за ней.
        material.roughness = .064;
        material.thickness = .23;
        material.ior = 1.47;
        material.attenuationColor.set(0xd7e9e6);
        material.attenuationDistance = 2.2;
        material.transparent = true;
        material.opacity = .81;
      } else if (['Burnt orange enamel', 'Satin aluminium'].includes(material?.name)) {
        const metal = material.name === 'Satin aluminium';
        material.normalMap = normal;
        material.normalScale.setScalar(metal ? .23 : .26);
        material.roughnessMap = roughness;
        material.roughness = 1;
        if (metal) {
          material.anisotropy = .46;
        }
      }
    });
  } catch (error) {
    dispose();
    throw error;
  }

  const origin = [front.position.z, rear.position.z, shuttle.position.x, shuttle.position.y];
  const easing = t => t * t * (3 - 2 * t);
  const clamp = value => Math.max(0, Math.min(1, value));
  let destination = 0;
  let position = 0;
  let startPosition = 0;
  let progress = 1;
  let x = 0;
  let y = 0;
  let targetX = 0;
  let targetY = 0;
  let pending = 0;
  let previous = 0;
  let visible = true;
  let dirty = true;
  let stopped = false;

  function render(now) {
    pending = 0;
    const elapsed = previous ? Math.min((now - previous) / 1000, .05) : .016;
    previous = now;
    if (progress < 1) {
      progress = Math.min(1, progress + elapsed / .86);
      position = startPosition + (destination - startPosition) * easing(progress);
    }
    const damping = 1 - Math.exp(-14 * elapsed);
    x += (targetX - x) * damping;
    y += (targetY - y) * damping;
    if (dirty) {
      const { width, height } = frame.getBoundingClientRect();
      if (!width || !height) return;
      const aspect = width / height;
      camera.left = -2.075 * aspect;
      camera.right = 2.075 * aspect;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(Math.round(width), Math.round(height), false);
      dirty = false;
    }

    // Вначале разъезжаются кожухи. Каретка идёт по уже открытой направляющей.
    const travel = easing(clamp((position - .31) / .69));
    front.position.z = origin[0] + .54 * position;
    rear.position.z = origin[1] - .54 * position;
    shuttle.position.x = origin[2] + .64 * travel;
    shuttle.position.y = origin[3] + .78 * travel;
    stand.rotation.set(x, y, 0);
    renderer.render(scene, camera);
    if (progress < 1 || Math.abs(targetX - x) + Math.abs(targetY - y) > .0004) schedule();
    else previous = 0;
  }

  function schedule() {
    if (!pending && visible && !document.hidden && !stopped) pending = requestAnimationFrame(render);
  }

  function pointer(event) {
    if (event.pointerType !== 'mouse') return;
    const bounds = frame.getBoundingClientRect();
    targetX = (.5 - (event.clientY - bounds.top) / bounds.height) * .14;
    targetY = ((event.clientX - bounds.left) / bounds.width - .5) * .2;
    schedule();
  }
  function pointerLeave() {
    targetX = targetY = 0;
    schedule();
  }
  function visibility() {
    if (visible && !document.hidden) schedule();
    else {
      cancelAnimationFrame(pending);
      pending = previous = 0;
    }
  }

  function contextLost(event) {
    event.preventDefault();
    onFallback();
  }

  const resize = new ResizeObserver(() => {
    dirty = true;
    schedule();
  });
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    visibility();
  });
  resize.observe(frame);
  intersection.observe(frame);
  frame.addEventListener('pointermove', pointer, { passive: true });
  frame.addEventListener('pointerleave', pointerLeave);
  document.addEventListener('visibilitychange', visibility);
  canvas.addEventListener('webglcontextlost', contextLost);

  render(performance.now());
  return {
    show(open) {
      destination = Number(open);
      startPosition = position;
      progress = 0;
      schedule();
    },
    destroy() {
      stopped = true;
      cancelAnimationFrame(pending);
      resize.disconnect();
      intersection.disconnect();
      frame.removeEventListener('pointermove', pointer);
      frame.removeEventListener('pointerleave', pointerLeave);
      document.removeEventListener('visibilitychange', visibility);
      canvas.removeEventListener('webglcontextlost', contextLost);
      dispose();
    },
  };
}
