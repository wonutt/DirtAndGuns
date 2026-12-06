import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { samplePerformance } from "./menu-performance.js?v=1";

const menu = document.getElementById("menu");
const form = document.getElementById("profile");
const canvas = document.getElementById("menu-room");
const music = document.getElementById("menu-music");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const narrow = matchMedia("(max-width: 700px)");
const up = new THREE.Vector3(0, 1, 0);
const roomCenter = .116;
const idleModes = ["watch", "walk", "dance", "armed"];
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
    const room = await loader.loadAsync("menu-room.glb");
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
    function bone(name) {
        return character.getObjectByName(name) ?? character.getObjectByName(name.replaceAll(".", ""));
    }
    const head = bone("head");
    const chest = bone("chest");
    const pelvis = bone("pelvis");
    const right = ["upper_arm.R", "forearm.R", "hand.R"].map(bone);
    const left = ["upper_arm.L", "forearm.L", "hand.L"].map(bone);
    const canPoseArms = [...right,...left].every(Boolean);
    const face = animateFace(character);
    const mixer = new THREE.AnimationMixer(character);
    const action = name => mixer.clipAction(THREE.AnimationClip.findByName(room.animations, name));
    const idle = action("Standing Idle").play();
    const step = action("Slow Walk").play();
    const walk = action("Walk").play();
    step.setEffectiveWeight(0);
    walk.setEffectiveWeight(0);
    const pose = {arms: [[0,0,0],[0,0,0]]};
    const tint = new THREE.Color();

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

    function pointBone(joint, direction) {
        const rotation = joint.getWorldQuaternion(new THREE.Quaternion());
        const delta = new THREE.Quaternion().setFromUnitVectors(up.clone().applyQuaternion(rotation), direction.normalize());
        const parent = joint.parent.getWorldQuaternion(new THREE.Quaternion());
        joint.quaternion.copy(parent.invert().multiply(delta.multiply(rotation)));
        joint.updateWorldMatrix(false, true);
    }

    function grip(arm, target) {
        const [upper, elbow, hand] = arm;
        const from = upper.getWorldPosition(new THREE.Vector3());
        const direction = target.clone().sub(from);
        const a = elbow.position.length();
        const b = hand.position.length();
        const length = THREE.MathUtils.clamp(direction.length(), .11, a+b-.008);
        direction.normalize();
        const along = (a*a - b*b + length*length)/(2*length);
        const lower = new THREE.Vector3(0,-1,0).addScaledVector(direction,direction.y).normalize();
        const bend = from.clone().addScaledVector(direction,along)
            .addScaledVector(lower, Math.sqrt(Math.max(0,a*a-along*along)));
        pointBone(upper,bend.clone().sub(from));
        pointBone(elbow,from.addScaledVector(direction,length).sub(bend));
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
        const stepWeight = performing ? pose.steps : dance ? .7*settle : 0;
        const walkWeight = walking ? settle : 0;
        idle.setEffectiveWeight(1-stepWeight-walkWeight);
        step.setEffectiveWeight(stepWeight);
        walk.setEffectiveWeight(walkWeight);
        idle.time = (performing ? time : age) % idle.getClip().duration;
        // A step cycle spans four beats and stays in phase after a seek or loop.
        step.time = performing ? (time % 2)/2 * step.getClip().duration : age*1.35 % step.getClip().duration;
        walk.time = age % walk.getClip().duration;
        mixer.update(0);

        const mark = chosenTarget || pointerTarget;
        const beat = age*5.5;
        let x = (narrow.matches ? roomCenter : 1.17) + (performing ? pose.x : 0);
        let z = .81 + (performing ? pose.z : 0);
        let facing = performing ? pose.facing : -.13;
        if (walking) {
            const phase = age*.72;
            const width = narrow.matches ? .36 : .62;
            x += settle*width*Math.sin(phase);
            z += settle*.30*Math.cos(phase);
            facing = Math.atan2(width*Math.cos(phase),-.30*Math.sin(phase));
        } else if (dance) {
            x += settle*.23*Math.sin(beat*.5);
            z += settle*.14*Math.sin(beat);
            facing += settle*.47*Math.sin(beat*.5);
            chest?.rotateZ(settle*.19*Math.sin(beat));
            head?.rotateZ(-settle*.13*Math.sin(beat));
        }
        const angle = performing ? pose.angle*.24 : 0;
        const close = performing ? pose.close : .19;
        const distance = THREE.MathUtils.lerp(narrow.matches ? 5.6 : 6.32, narrow.matches ? 4.3 : 4.62, close);
        const targetY = narrow.matches ? .38+.19*close : .89+.24*close;
        camera.position.set(roomCenter + distance*Math.sin(angle),targetY + .65-.23*close,
            z + distance*Math.cos(angle));
        camera.lookAt(roomCenter,targetY,.75);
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
        character.position.set(x,performing ? pose.bounce : 0,z);
        shadow.position.set(x,.012,z);
        if (performing) {
            pelvis?.rotateZ(pose.roll*.35);
            chest?.rotateX(pose.pitch);
            chest?.rotateZ(pose.roll);
            head?.rotateX(pose.nod);
            head?.rotateZ(pose.tilt);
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

        if (!armed && (performing || dance) && canPoseArms) {
            for (const [i, arm] of [right,left].entries()) {
                arm[0].getWorldPosition(shoulder);
                if (performing) {
                    destination.fromArray(pose.arms[i]);
                } else {
                    const phase = beat+i*Math.PI;
                    const raise = (.5+.5*Math.sin(phase))*settle;
                    destination.set((i === 0 ? -1 : 1)*(.13+.13*raise),-.26+.46*raise,.13+.09*Math.cos(phase));
                }
                destination.applyAxisAngle(up,character.rotation.y).add(shoulder);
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
