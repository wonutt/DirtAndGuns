import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { samplePerformance } from "./menu-performance.js?v=3";
import { createGuitar } from "./menu-guitar.js?v=1";
import { jointOf, plantedSteps, sampleRig, setWorldRotation, solveLimb } from "./menu-rig.js?v=5";

const menu = document.getElementById("menu");
const form = document.getElementById("profile");
const canvas = document.getElementById("menu-room");
const music = document.getElementById("menu-music");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const narrow = matchMedia("(max-width: 700px)");
const up = new THREE.Vector3(0, 1, 0);
const down = new THREE.Vector3(0, -1, 0);
const roomCenter = .116;
const singerMark = .86;
const idleModes = ["watch", "walk", "dance", "armed"];
const orbitStart = 130.66;
const orbitEnd = 138.85;
const standX = .124;
const standZ = .183;
const standCenterZ = standZ + .871;
const singerZ = .78;
const aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -3.05);
const ray = new THREE.Raycaster();

function approachAngle(from, to, blend) {
    return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * blend;
}

function finishLoading(mode) {
    canvas.dataset.ready = mode;
    canvas.dispatchEvent(new Event("menuready"));
}

function animateFace(character) {
    const face = { singing: {value: 0}, vowel: {value: 1}, blink: {value: 0}, wink: {value: 0} };
    character.traverse(mesh => {
        if (!mesh.isMesh || !mesh.material?.map || mesh.material.name !== "Face") return;
        mesh.material.onBeforeCompile = shader => {
            Object.assign(shader.uniforms, face);
            shader.fragmentShader = `
                uniform float singing;
                uniform float vowel;
                uniform float blink;
                uniform float wink;
                float faceOval(vec2 uv, vec2 center, vec2 size) {
                    return 1.0-smoothstep(0.82,1.08,length((uv-center)/size));
                }
            ` + shader.fragmentShader.replace("#include <map_fragment>", `
                #include <map_fragment>
                vec2 mouth = vec2(0.50,0.788+singing*0.004);
                float lips = faceOval(vMapUv,mouth,vec2(0.048*vowel,0.009+singing*0.026));
                float openMouth = faceOval(vMapUv,mouth,vec2(0.038*vowel,0.004+singing*0.019));
                diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.22,0.033,0.037),lips*singing*0.75);
                diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.048,0.008,0.012),openMouth*singing);
                float lowerLip = faceOval(vMapUv,mouth+vec2(0.0,singing*0.014),vec2(0.026,0.004));
                diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.39,0.078,0.079),lowerLip*singing*0.58);
                for (int eye = 0; eye < 2; ++eye) {
                    vec2 center = vec2(eye == 0 ? 0.424 : 0.578,0.610);
                    float closeEye = max(blink,eye == 0 ? wink : 0.0);
                    vec3 skin = texture2D(map,center+vec2(0.0,0.065)).rgb;
                    diffuseColor.rgb = mix(diffuseColor.rgb,skin,faceOval(vMapUv,center,vec2(0.045,0.041))*closeEye);
                    float lashes = faceOval(vMapUv,center,vec2(0.034,0.006));
                    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.12,0.035,0.026),lashes*closeEye);
                }
            `);
        };
    });
    return face;
}

async function startScene() {
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const loader = new GLTFLoader();
    const room = await loader.loadAsync("menu-room.glb?v=2");
    const scene = new THREE.Scene();
    scene.add(room.scene);
    scene.add(new THREE.HemisphereLight(0xffe6cc, 0x5d453b, 2.05));
    const key = new THREE.PointLight(0xffbc83, 38, 9);
    key.position.set(1.5, 3.2, 2.7);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffe4cf, 1.05);
    fill.position.set(roomCenter, 3.2, 4);
    scene.add(fill);
    const rim = new THREE.PointLight(0xe9ac78, 10, 6);
    rim.position.set(roomCenter, 2.4, -.55);
    scene.add(rim);

    const character = room.scene.getObjectByName("Human_Female") ?? room.scene.getObjectByName("Human Female");
    if (!character) throw Error("The menu character is missing.");
    if (document.documentElement.hasAttribute("data-android")) {
        const hair = character.getObjectByName("Layered_Waves") ?? character.getObjectByName("Layered Waves");
        hair?.traverse(mesh => {
            if (!mesh.isMesh) return;
            const positions = mesh.geometry.getAttribute("position");
            for (let i = 0; i < positions.count; ++i) {
                const y = positions.getY(i);
                const crown = THREE.MathUtils.smoothstep(y, 1.55, 1.65);
                const width = 1 + .19 * crown;
                positions.setXYZ(i, positions.getX(i) * width, y + .018 * crown,
                    -.012 + (positions.getZ(i) + .012) * width);
            }
            positions.needsUpdate = true;
        });
    }
    const bone = name => jointOf(character,name);
    const head = bone("head");
    const chest = bone("chest");
    const pelvis = bone("pelvis");
    const neck = bone("neck");
    const restHead = head.quaternion.clone();
    const restNeck = neck.quaternion.clone();
    const right = ["upper_arm.R", "forearm.R", "hand.R"].map(bone);
    const left = ["upper_arm.L", "forearm.L", "hand.L"].map(bone);
    const fretFingers = bone("fingers.L");
    const canPoseArms = [...right,...left].every(Boolean);
    const face = animateFace(character);
    const feet = plantedSteps(character);
    const stand = new THREE.Group();
    const standMesh = room.scene.getObjectByName("stand");
    const micMesh = room.scene.getObjectByName("Mic");
    stand.add(standMesh);
    scene.add(stand);
    const microphone = new THREE.Group();
    const dock = new THREE.Object3D();
    const gripOffset = new THREE.Vector3(.003,5.26,-.05).multiply(micMesh.scale);
    dock.position.copy(micMesh.position).add(gripOffset);
    stand.add(dock);
    micMesh.position.copy(gripOffset).negate();
    microphone.add(micMesh);
    scene.add(microphone);
    const guitar = createGuitar();
    scene.add(guitar);
    const micPosition = new THREE.Vector3();
    const mixer = new THREE.AnimationMixer(character);
    const action = name => mixer.clipAction(THREE.AnimationClip.findByName(room.animations, name));
    const idle = action("Standing Idle").play();
    const step = action("Slow Walk").play();
    const walk = action("Walk").play();
    const sampleBase = sampleRig(mixer,[head,neck,chest,pelvis,...right,...left,fretFingers,...feet.joints]);
    step.setEffectiveWeight(0);
    walk.setEffectiveWeight(0);
    const pose = {arms: [[0,0,0],[0,0,0]]};
    const stepPose = {arms: [[0,0,0],[0,0,0]]};
    const tint = new THREE.Color();
    const orbitAngle = time => THREE.MathUtils.smoothstep(time,orbitStart,orbitEnd)*Math.PI*2;
    const crossover = time => {
        if (time <= orbitStart || time >= orbitEnd) return 0;
        const a = orbitAngle(time);
        return .054*Math.sin(a)+.119*Math.cos(a);
    };
    const leadRoute = (time, target) => {
        samplePerformance(time,stepPose);
        const solo = THREE.MathUtils.smoothstep(time,85.88,87.8)
            * (1-THREE.MathUtils.smoothstep(time,121.8,124.1));
        const finale = THREE.MathUtils.smoothstep(time,124.1,126.45)
            * (1-THREE.MathUtils.smoothstep(time,140.85,142.05));
        const a = orbitAngle(time);
        const depth = singerZ-standCenterZ;
        const aroundX = standX-standX*Math.cos(a)-depth*Math.sin(a);
        const aroundZ = standCenterZ-standX*Math.sin(a)+depth*Math.cos(a);
        const x = singerMark + solo*.58
            + THREE.MathUtils.lerp(stepPose.x*(.24+solo*.05),aroundX,finale);
        const z = THREE.MathUtils.lerp(singerZ + solo*.22 + stepPose.z*(.30+solo*.25),aroundZ,finale);
        return target.set(x,0,z);
    };
    const walkRoute = (time,target) => {
        const entry = THREE.MathUtils.smoothstep(time,0,.65);
        return target.set(singerMark + entry*.62*Math.sin(time*.72),
            0,.65+entry*.30*Math.cos(time*.72));
    };
    const walkHeading = time => Math.atan2(.62*Math.cos(time*.72),-.30*Math.sin(time*.72));
    const danceRoute = (time,target) => {
        const entry = THREE.MathUtils.smoothstep(time,0,.65);
        return target.set(singerMark + entry*.23*Math.sin(time*2.75),
            0,.72+entry*.14*Math.sin(time*5.5));
    };

    const shadowMap = document.createElement("canvas");
    shadowMap.width = shadowMap.height = 64;
    const brush = shadowMap.getContext("2d");
    const fade = brush.createRadialGradient(32,32,2,32,32,30);
    fade.addColorStop(0,"rgba(15,5,4,.54)");
    fade.addColorStop(.5,"rgba(15,5,4,.27)");
    fade.addColorStop(1,"rgba(15,5,4,0)");
    brush.fillStyle = fade;
    brush.fillRect(0,0,64,64);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.10,.68),
        new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowMap),transparent:true,depthWrite:false}));
    shadow.rotation.x = -Math.PI/2;
    scene.add(shadow);

    const camera = new THREE.PerspectiveCamera(36, 1, .08, 30);
    function resize() {
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (!width || !height) return;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
    }

    let mount, muzzle, puff, light, tracer, shotSound;
    async function loadWeapon() {
        const weapon = await loader.loadAsync("menu-tommy.glb");
        const mesh = weapon.scene.children[0];
        mesh.quaternion.identity();
        mesh.position.set(0, 0, .095);
        mesh.scale.multiplyScalar(2.05);
        mount = new THREE.Group();
        mount.visible = false;
        mount.add(mesh);
        muzzle = new THREE.Object3D();
        muzzle.position.z = .315;
        mount.add(muzzle);
        puff = new THREE.Mesh(new THREE.IcosahedronGeometry(.062, 0), new THREE.MeshBasicMaterial({
            color: 0xffc258, transparent: true, opacity: .9
        }));
        puff.visible = false;
        muzzle.add(puff);
        light = new THREE.PointLight(0xffb547, 0, 2.5);
        muzzle.add(light);
        tracer = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
            new THREE.LineBasicMaterial({color: 0xffcf88, transparent: true, depthTest: false}));
        tracer.frustumCulled = false;
        tracer.visible = false;
        scene.add(mount, tracer);
        shotSound = new Audio("menu-shot.ogg");
        shotSound.preload = "auto";
        shotSound.volume = .13;
    }
    if (!reduceMotion && canPoseArms) void loadWeapon().catch(error => console.warn("Menu prop unavailable:", error.message));

    let pointerTarget = null;
    let chosenTarget = null;
    let firing = false;
    let shotTime = -1;
    let fireTimers = [];
    const destination = new THREE.Vector3();
    const shoulder = new THREE.Vector3();
    const aim = new THREE.Vector3();
    const location = new THREE.Vector3();
    const handTarget = new THREE.Vector3();
    const handRest = new THREE.Vector3();
    const palmOffset = new THREE.Vector3(.010,.034,-.018);
    const palmShift = new THREE.Vector3();
    const handRotation = new THREE.Quaternion();
    const neckRotation = new THREE.Quaternion();
    const fretGrip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),.70);
    const propTarget = new THREE.Vector3();
    const guitarBack = new THREE.Quaternion().setFromEuler(new THREE.Euler(0,Math.PI,1.02));
    const guitarFront = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.08,0,.27));
    const actorTurn = new THREE.Quaternion();

    function aimAt(element) {
        const bounds = canvas.getBoundingClientRect();
        const hit = element.getBoundingClientRect();
        ray.setFromCamera(new THREE.Vector2(
            2 * (hit.left + hit.width/2 - bounds.left) / bounds.width - 1,
            1 - 2 * (hit.top + hit.height/2 - bounds.top) / bounds.height
        ), camera);
        return ray.ray.intersectPlane(aimPlane, new THREE.Vector3());
    }

    for (const button of form.querySelectorAll("button")) {
        button.addEventListener("pointerenter", () => { pointerTarget = button; });
        button.addEventListener("pointerleave", () => { if (pointerTarget === button) pointerTarget = null; });
        button.addEventListener("focus", () => { pointerTarget = button; });
        button.addEventListener("blur", () => { if (pointerTarget === button) pointerTarget = null; });
    }

    const grip = (arm,target) => solveLimb(arm,target,down);

    function positionProps(time, performing, armed) {
        const step = (start,end) => THREE.MathUtils.smoothstep(time,start,end);
        const micReach = performing ? Math.max(step(3.55,4.63)*(1-step(85.28,85.88)),
            step(124.08,124.69)*(1-step(140.58,141.03))) : 0;
        const micCarry = performing ? Math.max(step(4.63,5.29)*(1-step(83.53,85.28)),
            step(124.69,125.39)*(1-step(139.18,140.58))) : 0;
        dock.getWorldPosition(micPosition);
        propTarget.copy(micPosition);
        if (micCarry) {
            character.localToWorld(handTarget.set(.108,1.387,.191));
            propTarget.lerp(handTarget,micCarry);
        }
        if (micReach) {
            left[2].getWorldQuaternion(handRotation);
            palmShift.copy(palmOffset).applyQuaternion(handRotation);
            left[2].getWorldPosition(handRest);
            handTarget.copy(propTarget).sub(palmShift);
            grip(left,handRest.lerp(handTarget,micReach));
            if (micCarry) {
                left[2].localToWorld(handTarget.copy(palmOffset));
                propTarget.lerp(handTarget,THREE.MathUtils.smoothstep(micCarry,0,.20));
            }
        }
        microphone.position.copy(propTarget);
        microphone.rotation.set(-.09*micCarry,character.rotation.y*micCarry,.23*micCarry);

        const takeGuitar = performing ? step(85.8,86.91)*(1-step(123.48,124.04)) : 0;
        const front = performing ? step(86.91,88.30)*(1-step(121.48,123.48)) : 0;
        const guitarWindow = performing ? step(85.20,85.84)*(1-step(124.04,124.52)) : 0;
        const sweep = Math.sin(Math.PI*front);
        guitar.visible = !armed;
        guitar.position.set(.03+.28*sweep,1.03-.08*front+.12*sweep,-.162+.368*front);
        character.localToWorld(guitar.position);
        actorTurn.setFromAxisAngle(up,character.rotation.y);
        guitar.quaternion.copy(guitarBack).slerp(guitarFront,front).premultiply(actorTurn);
        guitar.updateWorldMatrix(true,true);
        const playing = performing ? step(88.30,88.51)*(1-step(121.16,121.48)) : 0;
        if (guitarWindow) {
            right[0].getWorldPosition(shoulder);
            handTarget.set(-.105,-.339,-.035).applyAxisAngle(up,character.rotation.y).add(shoulder);
            right[2].getWorldPosition(handRest);
            grip(right,handRest.lerp(handTarget,guitarWindow));
        }
        if (takeGuitar) {
            const fret = .116+.105*front+.035*front*Math.sin(time*4.2);
            const onNeck = THREE.MathUtils.smoothstep(front,.79,1);
            guitar.localToWorld(handTarget.set(fret,
                THREE.MathUtils.lerp(.047,-.048,onNeck), THREE.MathUtils.lerp(.043,-.018,onNeck)));
            left[2].getWorldPosition(handRest);
            grip(left,handRest.lerp(handTarget,takeGuitar));
            if (onNeck) {
                left[2].getWorldQuaternion(handRotation);
                guitar.getWorldQuaternion(neckRotation).multiply(fretGrip);
                setWorldRotation(left[2],handRotation.slerp(neckRotation,onNeck));
                fretFingers?.rotateX(-.82*onNeck);
            }
            if (playing) {
                const stroke = Math.sin((time-.39)*Math.PI*8);
                guitar.localToWorld(handTarget.set(-.09,.029+.038*stroke*playing,.050));
                right[2].getWorldPosition(handRest);
                grip(right,handRest.lerp(handTarget,playing));
            }
        }
        canvas.dataset.mic = !stand.visible ? "hidden" : micCarry > .5 ? "in-hand" : "in-stand";
        canvas.dataset.guitar = front > .95 ? "playing" : front > .02 ? "moving" : "on-back";
        canvas.dataset.strum = playing > 0 ? "active" : "rest";
    }

    function fire(i) {
        shotTime = performance.now();
        const end = aimAt(chosenTarget);
        if (end) {
            const start = muzzle.getWorldPosition(new THREE.Vector3());
            tracer.geometry.attributes.position.setXYZ(0,start.x,start.y,start.z);
            tracer.geometry.attributes.position.setXYZ(1,end.x,end.y,end.z);
            tracer.geometry.attributes.position.needsUpdate = true;
        }
        shotSound.currentTime = 0;
        void shotSound.play().catch(() => {});
        chosenTarget.classList.remove("shot");
        void chosenTarget.offsetWidth;
        chosenTarget.classList.add("shot");
        canvas.dataset.shots = String(i+1);
    }

    window.dgMenu = {
        select(button, proceed) {
            if (!mount || !mount.visible || menu.hidden || !button || document.hidden) return false;
            if (firing) return true;
            firing = true;
            chosenTarget = button;
            for (let i = 0; i < 4; i++) fireTimers.push(setTimeout(() => fire(i), 75 + i*98));
            fireTimers.push(setTimeout(() => {
                button.classList.remove("shot");
                chosenTarget = null;
                firing = false;
                fireTimers = [];
                proceed();
            }, 465));
            return true;
        }
    };
    window.addEventListener("pagehide", () => {
        fireTimers.forEach(clearTimeout);
        chosenTarget?.classList.remove("shot");
        chosenTarget = null;
        firing = false;
        shotSound?.pause();
    });

    let age = 0;
    let previous = 0;
    let idleMode = null;
    music.addEventListener("ended", () => {
        if (reduceMotion) return;
        const choices = idleModes.filter(mode => mode !== idleMode && (mode !== "armed" || mount));
        idleMode = choices[Math.floor(Math.random()*choices.length)];
        age = 0;
    });
    function draw(now) {
        requestAnimationFrame(draw);
        if (menu.hidden || document.hidden || !canvas.clientWidth) {
            previous = 0;
            return;
        }
        const dt = previous ? Math.min(.05, (now-previous)/1000) : .016;
        previous = now;
        age += dt;
        const performing = !idleMode && !reduceMotion && !music.paused;
        const time = music.currentTime;
        if (performing) samplePerformance(time, pose);
        const dance = idleMode === "dance";
        const walking = idleMode === "walk";
        const settle = Math.min(1, age/.65);
        const stepWeight = dance ? .32*settle : 0;
        const walkWeight = walking ? .45*settle : 0;
        idle.setEffectiveWeight(1-stepWeight-walkWeight);
        step.setEffectiveWeight(stepWeight);
        walk.setEffectiveWeight(walkWeight);
        idle.time = (performing ? time : age) % idle.getClip().duration;
        step.time = age*1.25 % step.getClip().duration;
        walk.time = age % walk.getClip().duration;
        sampleBase();
        if (performing || dance || walking) {
            neck.quaternion.copy(restNeck);
            head.quaternion.copy(restHead);
        }

        const mark = chosenTarget || pointerTarget;
        const beat = age*5.5;
        const route = performing ? leadRoute : walking ? walkRoute : dance ? danceRoute : null;
        const movementTime = performing ? time : age;
        if (route) route(movementTime,location);
        else location.set(singerMark,0,singerZ);
        const {x,z} = location;
        let facing = performing ? pose.facing : -.13;
        if (walking) {
            facing = walkHeading(age);
        } else if (dance) {
            facing += settle*.47*Math.sin(beat*.5);
            chest.rotateZ(settle*.11*Math.sin(beat));
            head.rotateZ(-settle*.057*Math.sin(beat));
        }
        const angle = performing ? pose.angle*.24 : 0;
        const close = performing ? pose.close : .19;
        const portrait = narrow.matches;
        const distance = Math.max(THREE.MathUtils.lerp(portrait ? 5.6 : 6.36, portrait ? 4.64 : 4.86, close),
            portrait ? 1.04/(camera.aspect*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))) : 0);
        const targetX = portrait ? singerMark+.14 : roomCenter;
        const targetY = portrait ? .28+.15*close : .89+.24*close;
        camera.position.set(targetX + distance*Math.sin(angle),targetY + .65-.23*close,
            singerZ + distance*Math.cos(angle));
        camera.lookAt(targetX,targetY,singerZ);
        camera.updateMatrixWorld();

        key.color.setHex(performing ? pose.previousLight : 0xffbc83);
        if (performing) key.color.lerp(tint.setHex(pose.light),pose.lightBlend);
        key.position.set(roomCenter,3.1,2.7);
        key.intensity = performing ? 31+8*pose.accent : 37;
        rim.color.copy(key.color);
        rim.intensity = performing && pose.section === "solo" ? 23 : 11;
        face.singing.value = performing ? pose.mouth : 0;
        face.vowel.value = performing ? pose.vowel : 1;
        face.blink.value = performing ? pose.blink : 0;
        face.wink.value = performing ? pose.wink : 0;

        const armed = !!mount && (firing || idleMode === "armed");
        if (mount) mount.visible = armed;
        stand.visible = microphone.visible = idleMode === null;
        stand.position.set(singerMark+standX,0,standZ);
        dock.getWorldPosition(micPosition);
        const crouch = performing ? THREE.MathUtils.smoothstep(time,126.7,128.24)
            * (1-THREE.MathUtils.smoothstep(time,128.72,130.43)) : 0;
        const orbiting = performing && time >= orbitStart && time <= orbitEnd;
        const hipBeat = Math.sin((time-.39)*Math.PI*4);
        const lapSway = orbiting ? Math.sin(Math.PI*(time-orbitStart)/(orbitEnd-orbitStart)) : 0;
        character.position.set(x,route ? -.030+(performing ? pose.bounce*.40 : 0)
            -crouch*(.332-.018*hipBeat)+lapSway*.022*hipBeat : 0,z);
        shadow.position.set(x,.012,z);
        if (performing) {
            const atMic = pose.section !== "solo";
            pelvis.rotateZ(pose.roll*.29 + (.14*crouch+.11*lapSway)*hipBeat);
            pelvis.rotateY(.12*lapSway*Math.sin((time-.39)*Math.PI*2));
            chest.rotateX(pose.pitch*.62 + .21*crouch);
            chest.rotateZ(pose.roll*.63 - (.08*crouch+.13*lapSway)*hipBeat);
            if (atMic && !orbiting) {
                const toMic = Math.atan2(micPosition.x-x,micPosition.z-z);
                facing = THREE.MathUtils.lerp(facing,toMic,.48);
                neck.rotateX(.033+pose.nod*.19);
            } else if (orbiting) {
                facing = -.065+.18*Math.sin(orbitAngle(time))+.075*lapSway*hipBeat;
            }
            head.rotateX(pose.nod*.46-.13*crouch);
            head.rotateZ(pose.tilt*.48);
        }
        if (mark && (armed || idleMode === "watch" || !performing && !idleMode) && !reduceMotion) {
            const target = aimAt(mark);
            if (target) {
                const bearing = Math.atan2(target.x-x,target.z-z);
                facing = THREE.MathUtils.clamp(bearing,-1.16,1.16);
                head?.rotateY(THREE.MathUtils.clamp(bearing-facing,-.28,.28));
            }
        }
        character.rotation.y = approachAngle(character.rotation.y,facing,Math.min(1,dt*12));
        character.updateWorldMatrix(true,true);
        if (route) feet.update(movementTime,walking ? .79 : .86,route,character.rotation.y,
            walking ? walkHeading : undefined,performing ? crossover : undefined);

        if (!armed && (performing || dance) && canPoseArms) {
            for (const [i, arm] of [right,left].entries()) {
                arm[0].getWorldPosition(shoulder);
                if (performing) {
                    destination.fromArray(pose.arms[i]);
                    if (orbiting && i === 0) {
                        destination.set(-.20-.036*hipBeat,-.27+.11*hipBeat,.09+.09*lapSway);
                    }
                } else {
                    const phase = beat+i*Math.PI;
                    const raise = (.5+.5*Math.sin(phase))*settle;
                    destination.set((i === 0 ? -1 : 1)*(.13+.13*raise),-.26+.46*raise,.13+.09*Math.cos(phase));
                }
                destination.applyAxisAngle(up,character.rotation.y).add(shoulder);
                if (performing && Math.abs(destination.x-micPosition.x)<.095 && destination.z>micPosition.z-.07) {
                    destination.x = micPosition.x+(i === 0 ? -.14 : .14);
                }
                grip(arm,destination);
            }
        }
        if (armed) {
            const blink = 1-THREE.MathUtils.clamp((now-shotTime)/76,0,1);
            const target = mark ? aimAt(mark) : null;
            right[0].getWorldPosition(shoulder);
            destination.copy(target ?? new THREE.Vector3(x-.45,1.04,z+2.5));
            aim.copy(destination).sub(shoulder).normalize();
            grip(right,shoulder.clone().addScaledVector(aim,.31-blink*.015).add(new THREE.Vector3(0,-.11,0)));
            mount.position.copy(right[2].getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0,.015,0));
            mount.lookAt(destination);
            grip(left,mount.position.clone().addScaledVector(aim,.14).add(new THREE.Vector3(0,-.055,0)));
            puff.visible = shotTime > 0 && blink > 0;
            puff.scale.setScalar(.5+blink);
            light.intensity = shotTime > 0 ? blink*4 : 0;
            tracer.visible = shotTime > 0 && blink > .34;
            tracer.material.opacity = blink*.7;
        }
        positionProps(time,performing,armed);
        if (crouch) {
            right[2].getWorldPosition(handRest);
            handTarget.set(singerMark+standX-.035,.83,standCenterZ-.045);
            grip(right,handRest.lerp(handTarget,crouch));
        }
        canvas.dataset.finale = crouch > .05 ? "crouch" : orbiting ? "orbit" : "base";
        if (!armed && tracer) tracer.visible = false;
        canvas.dataset.section = performing ? pose.section : idleMode ? `idle-${idleMode}` : "waiting";
        renderer.render(scene,camera);
        if (!canvas.dataset.ready) {
            document.body.classList.add("has-menu-room");
            finishLoading("stage");
        }
    }
    new ResizeObserver(resize).observe(canvas);
    resize();
    requestAnimationFrame(draw);
}

startScene().catch(error => {
    console.warn("Menu room unavailable:",error.message);
    finishLoading("fallback");
});
