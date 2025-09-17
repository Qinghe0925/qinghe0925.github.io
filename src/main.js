import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

// 1. 基础初始化（核心：修改相机最低高度为-0.3）
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xffffff);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 0.8, 5); // 初始位置仍高于最低限制
const CAMERA_MIN_HEIGHT = -0.3; // 相机最低高度：从0.1改为-0.3（允许轻微低于地面但不穿太深）

const renderer = new THREE.WebGLRenderer({ 
    canvas: document.getElementById('app'),
    antialias: true,
    powerPreference: 'high-performance'
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.needsUpdate = true;
renderer.shadowMap.renderSingleSided = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;

// 加载全景图并设置为环境贴图（不会随摄像机移动）
const textureLoader = new THREE.TextureLoader();
const skyboxTexture = textureLoader.load(
    './skybox/texture.png',
    function (texture) {
        console.log('全景环境贴图加载成功');
        texture.mapping = THREE.EquirectangularReflectionMapping; // 告诉 Three 这是 equirectangular 格式
        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        pmremGenerator.compileEquirectangularShader();
        const envMap = pmremGenerator.fromEquirectangular(texture).texture;
        // 设置为场景环境（用于反射和全局光照，不会动）
        scene.environment = envMap;
        scene.background = envMap;
        pmremGenerator.dispose();
    },
    function (xhr) {
        console.log((xhr.loaded / xhr.total * 100) + '% 加载中...');
    },
    function (error) {
        console.warn('全景环境贴图加载失败，将使用默认环境', error);
    }
);

// 2. 轨道控制器（核心：按新最低高度-0.3约束相机）
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 2;
controls.maxDistance = 3;
controls.target.set(0, 1, 0);
controls.autoRotate = false;
controls.autoRotateSpeed = 0;
controls.update();

// 监听控制器更新，强制相机y轴不低于-0.3
controls.addEventListener('change', () => {
    if (camera.position.y < CAMERA_MIN_HEIGHT) {
        camera.position.y = CAMERA_MIN_HEIGHT; // 低于-0.3时强制拉回
        controls.target.y = Math.max(controls.target.y, CAMERA_MIN_HEIGHT); // 同步约束目标点
    }
});


// 3. 展厅环境创建（不变，地板y=-0.5仍低于相机最低高度-0.3）
const ROOM_SIZE = { width: 10, depth: 10, height: 5 };
function createWhiteEnvironment() {
    // 创建具有反射效果的“地板”
    const floorReflector = new Reflector(
        new THREE.PlaneGeometry(ROOM_SIZE.width, ROOM_SIZE.depth),
        {
            color: new THREE.Color(0x889999),
            textureWidth: 1024,
            textureHeight: 1024,
            clipBias: 0.003,
            recursion: 1,
            reflectivity: 0,
        }
    );
    floorReflector.rotation.x = -Math.PI / 2;
    floorReflector.position.y = -0.5;
    floorReflector.receiveShadow = true;
    scene.add(floorReflector);

    // 天花板
    const ceiling = new THREE.Mesh(
        new THREE.PlaneGeometry(ROOM_SIZE.width, ROOM_SIZE.depth),
        new THREE.MeshStandardMaterial({ 
            color: 0xaaaaaa, 
            roughness: 0.6, 
            metalness: 0.1, 
            emissive: 0xffffff, 
            emissiveIntensity: 0.2
        })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = ROOM_SIZE.height - 0.5;
    scene.add(ceiling);

    // 墙面材质
    const wallMat1 = new THREE.MeshStandardMaterial({ 
        color: 0xFFF5E6, 
        roughness: 0.5, 
        metalness: 0.2,
        emissive: 0x000000, 
        emissiveIntensity: 0.05,
        shadowSide: THREE.DoubleSide
    });
    const wallMat2 = new THREE.MeshStandardMaterial({ 
        color: 0x333333, 
        roughness: 0.5, 
        metalness: 0.2,
        emissive: 0x000000, 
        emissiveIntensity: 0.05,
        shadowSide: THREE.DoubleSide
    });
    // 后墙
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(ROOM_SIZE.width, ROOM_SIZE.height, 0.1), wallMat1);
    backWall.position.set(0, ROOM_SIZE.height / 2 - 0.5, -ROOM_SIZE.depth / 2);
    backWall.receiveShadow = true;
    scene.add(backWall);
    // 右墙
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, ROOM_SIZE.height, ROOM_SIZE.depth), wallMat2);
    rightWall.position.set(ROOM_SIZE.width / 2, ROOM_SIZE.height / 2 - 0.5, 0);
    rightWall.receiveShadow = true;
    scene.add(rightWall);
}


// 4. 灯光系统（不变）
function addBaseLights() {
    const ambientLight = new THREE.AmbientLight(0xffffff, 2);
    scene.add(ambientLight);

    const mainLight = new THREE.DirectionalLight(0xffffff, 4);
    mainLight.position.set(6, 10, 4);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.set(4096, 4096);
    mainLight.shadow.camera.near = 0.1;
    mainLight.shadow.camera.far = 30;
    mainLight.shadow.camera.left = -10;
    mainLight.shadow.camera.right = 10;
    mainLight.shadow.camera.top = 10;
    mainLight.shadow.camera.bottom = -10;
    mainLight.shadow.bias = -0.0002;
    mainLight.shadow.radius = 2;
    scene.add(mainLight);

    const fillLight = new THREE.DirectionalLight(0xfff0e0, 0);
    fillLight.position.set(-6, 8, -4);
    fillLight.castShadow = false;
    scene.add(fillLight);

    const spotLightTop = new THREE.SpotLight(0xffffff, 5);
    spotLightTop.position.set(0, 6, 0);
    spotLightTop.target.position.set(0, 1, 0);
    spotLightTop.angle = Math.PI / 5;
    spotLightTop.penumbra = 0.2;
    spotLightTop.distance = 12;
    spotLightTop.decay = 1.5;
    spotLightTop.castShadow = true;
    spotLightTop.shadow.mapSize.set(2048, 2048);
    spotLightTop.shadow.camera.near = 1;
    spotLightTop.shadow.camera.far = 8;
    spotLightTop.shadow.bias = -0.0001;
    scene.add(spotLightTop);
    scene.add(spotLightTop.target);
}


// 5. 交互控制相关（不变）
const partConfig = {
    hood: { initRot: new THREE.Euler(Math.PI / 0.5, 0, 0), openRot: new THREE.Euler(Math.PI / 0.6, 0, 0), speed: 0.05, isOpen: false },
    doorL: { initRot: new THREE.Euler(0, 0, 0), openRot: new THREE.Euler(0, Math.PI / -2.5, 0), speed: 0.05, isOpen: false },
    doorR: { initRot: new THREE.Euler(0, 0, 0), openRot: new THREE.Euler(0, -Math.PI / -2.5, 0), speed: 0.05, isOpen: false },
    rear: { initRot: new THREE.Euler(0, 0, 0), openRot: new THREE.Euler(Math.PI / 3, 0, 0), speed: 0.05, isOpen: false }
};
const loadedParts = {};
const controlSphereGroup = new THREE.Group();
scene.add(controlSphereGroup);

// 创建控制球（仅原有可交互部件）
function createControlSphere(partName, pos) {
    const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 16, 16),
        new THREE.MeshStandardMaterial({ 
            color: 0x41DAFF, 
            transparent: true, 
            opacity: 0.4,
            emissive: 0x000000,
            emissiveIntensity: 0
        })
    );
    sphere.position.set(pos.x, pos.y + 0.3, pos.z);
    sphere.name = `control-${partName}`;
    sphere.castShadow = true;
    controlSphereGroup.add(sphere);
}

// 点击交互（仅原有部件）
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
window.addEventListener('click', (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    
    const hits = raycaster.intersectObjects(controlSphereGroup.children);
    if (hits.length > 0) {
        const partName = hits[0].object.name.split('-')[1];
        if (partConfig[partName]) {
            partConfig[partName].isOpen = !partConfig[partName].isOpen;
        }
    }
});

// 原有部件旋转更新（不变）
function updatePartRotation() {
    Object.keys(loadedParts).forEach(partName => {
        const part = loadedParts[partName];
        const config = partConfig[partName];
        if (!part || !config) return;
        
        const targetRot = config.isOpen ? config.openRot : config.initRot;
        part.rotation.x = THREE.MathUtils.lerp(part.rotation.x, targetRot.x, config.speed);
        part.rotation.y = THREE.MathUtils.lerp(part.rotation.y, targetRot.y, config.speed);
        part.rotation.z = THREE.MathUtils.lerp(part.rotation.z, targetRot.z, config.speed);
    });
}


// 6. 模型加载（核心修改：新增e300配置，统一材质）
function loadGLBModel(path, name, loaderEl) {
    const loader = new GLTFLoader();
    loader.load(
        `${path}${name}`,
        (gltf) => {
            const model = gltf.scene;
            model.name = name;
            
            // 关键：将e300.glb加入材质统一列表，与原有模型材质一致
            const shouldUnifyMaterial = [
                'amggtr.glb', 'hood.glb', 'doorL.glb', 'doorR.glb', 'rear.glb',
                'e300.glb', 'benz.glb' // 新增两个模型，统一材质
            ].includes(name);
            
            // 遍历模型网格，统一材质和阴影属性
            model.traverse(obj => {
                if (obj.isMesh) {
                    obj.castShadow = true;
                    obj.receiveShadow = true;
                    obj.shadowSide = THREE.DoubleSide;
                    
                    // 统一材质参数（与原有模型完全一致）
                    if (obj.material.isMeshStandardMaterial && shouldUnifyMaterial) {
                        obj.material.roughness = 0.25;
                        obj.material.metalness = 0.65;
                        obj.material.envMapIntensity = 1.5;
                        obj.material.emissive.set(0x000000);
                        obj.material.emissiveIntensity = 0;
                    }
                }
            });

            // 计算模型尺寸，用于适配缩放
            const box = new THREE.Box3().setFromObject(model);
            const size = box.getSize(new THREE.Vector3());
            let targetScale, pos, rot;

            // 按模型名称配置参数（核心：新增e300的固定位置/缩放/旋转）
            switch (name) {
                // 原有模型配置（不变）
                case 'hood.glb':
                    targetScale = (2.5 / Math.max(size.x, size.y, size.z)) * 0.385;
                    pos = new THREE.Vector3(0, -0.029, 0.26);
                    rot = partConfig.hood.initRot;
                    loadedParts.hood = model;
                    createControlSphere('hood', pos);
                    break;
                case 'doorL.glb':
                    targetScale = (2.5 / Math.max(size.x, size.y, size.z)) * 0.284;
                    pos = new THREE.Vector3(0.491, -0.105, 0.19);
                    rot = partConfig.doorL.initRot;
                    loadedParts.doorL = model;
                    createControlSphere('doorL', pos);
                    break;
                case 'doorR.glb':
                    targetScale = (2.5 / Math.max(size.x, size.y, size.z)) * 0.284;
                    pos = new THREE.Vector3(-0.491, -0.105, 0.19);
                    rot = partConfig.doorR.initRot;
                    loadedParts.doorR = model;
                    createControlSphere('doorR', pos);
                    break;
                case 'rear.glb':
                    targetScale = (2.5 / Math.max(size.x, size.y, size.z)) * 0.32;
                    pos = new THREE.Vector3(0, 0.179, -0.53);
                    rot = partConfig.rear.initRot;
                    loadedParts.rear = model;
                    createControlSphere('rear', pos);
                    break;
                // 新增：e300.glb 固定配置（可根据需求调整数值）
                case 'e300.glb':
                    // 缩放：按原始模型尺寸计算，确保与主模型（amggtr）比例协调
                    targetScale = (2.5 / Math.max(size.x, size.y, size.z)) * 1; 
                    // 位置：放在主模型左侧3个单位，y轴=-0.5（与地面对齐）
                    pos = new THREE.Vector3(-3, -0.5, 1); 
                    // 旋转：默认朝前（x/y/z=0，如需调整方向，修改欧拉角即可，例：绕y轴转90度为Math.PI/2）
                    rot = new THREE.Euler(0, 0.3, 0); 
                    break;
                case 'benz.glb':
                    // 缩放：按原始模型尺寸计算，确保与主模型（amggtr）比例协调
                    targetScale = (2.5 / Math.max(size.x, size.y, size.z)) * 0.8; 
                    // 位置：放在主模型左侧3个单位，y轴=-0.5（与地面对齐）
                    pos = new THREE.Vector3(8.7, 1.6, 0); 
                    // 旋转：默认朝前（x/y/z=0，如需调整方向，修改欧拉角即可，例：绕y轴转90度为Math.PI/2）
                    rot = new THREE.Euler(0, -Math.PI / 2, 0); 
                    break;
                // 原有主模型（amggtr）配置（不变）
                default: 
                    targetScale = 2.5 / Math.max(size.x, size.y, size.z);
                    pos = new THREE.Vector3(0, -0.5, 0);
                    rot = new THREE.Euler(0, 0, 0);
                    camera.position.set(0, 0.8, 5);
                    controls.target.set(0, 0, 0);
                    controls.update();
                    break;
            }

            // 应用缩放、位置、旋转配置
            model.scale.set(targetScale, targetScale, targetScale);
            model.position.copy(pos);
            model.rotation.copy(rot);
            scene.add(model);

            console.log(`模型 ${name} 加载成功`);
        },
        (xhr) => {
            if (loaderEl) loaderEl.textContent = `加载 ${name}... ${Math.round((xhr.loaded / xhr.total) * 100)}%`;
        },
        (err) => {
            console.error(`加载 ${name} 失败:`, err);
            if (loaderEl) {
                loaderEl.textContent = `加载 ${name} 失败`;
                setTimeout(() => loaderEl.classList.add('hidden'), 3000);
            }
        }
    );
}


// 7. 加载所有模型（核心修改：加入e300.glb）
function loadAllModels() {
    const loaderEl = document.getElementById('loading');
    const modelPath = './models/';
    // 模型列表新增e300.glb，保持原有加载顺序
    const models = ['amggtr.glb', 'hood.glb', 'doorL.glb', 'doorR.glb', 'rear.glb', 'e300.glb', 'benz.glb'];
    
    models.forEach((name, i) => {
        // 延迟加载，避免同时请求导致卡顿（原有逻辑不变）
        setTimeout(() => loadGLBModel(modelPath, name, loaderEl), i * 200);
    });

    // 加载完成后隐藏加载提示（原有逻辑不变）
    setTimeout(() => { if (loaderEl) loaderEl.classList.add('hidden'); }, 1000);
}


// 8. 辅助网格（不变）
function addGridHelper() {
    const grid = new THREE.GridHelper(10, 10, 0x777777, 0x777777);
    grid.position.y = -0.499;
    grid.position.z= 0;
    grid.material.opacity = 0.5;
    grid.material.transparent = true;
    scene.add(grid);
}

function addWindow1() {
    const grid = new THREE.GridHelper(10, 4, 0x000000, 0x000000);
    grid.position.y = -0.499;
    grid.position.z= 5;
    grid.rotation.x=Math.PI / 2;
    grid.material.opacity = 0.5;
    grid.material.transparent = true;
    scene.add(grid);
}

function addWindow2() {
    const grid = new THREE.GridHelper(10, 4, 0x000000, 0x000000);
    grid.position.y = -0.499;
    grid.position.z= 0;
    grid.position.x= -5;
    grid.rotation.z=Math.PI / 2;
    grid.material.opacity = 0.5;
    grid.material.transparent = true;
    scene.add(grid);
}


// 9. 窗口 resize 处理（不变）
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});


// 10. 动画循环（不变）
function animate() {
    requestAnimationFrame(animate);
    controls.update(); // 轨道控制器阻尼更新
    updatePartRotation(); // 原有部件（引擎盖/车门）旋转动画
    renderer.render(scene, camera); // 渲染场景
}


// 初始化执行（不变）
createWhiteEnvironment();
addBaseLights();
addGridHelper();
addWindow1();
addWindow2();
loadAllModels();
animate();