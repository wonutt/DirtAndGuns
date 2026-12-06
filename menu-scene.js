import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const menu = document.getElementById("menu");
const form = document.getElementById("profile");
const canvas = document.getElementById("menu-room");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const modes = ["watch", "walk", "dance", "armed"];
const mode = reduceMotion ? "watch" : modes[Math.floor(Math.random() * modes.length)];
const narrow = matchMedia("(max-width: 700px)");
const up = new THREE.Vector3(0, 1, 0);
const aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -3.05);
const ray = new THREE.Raycaster();

function approachAngle(from, to, blend) {
    return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * blend;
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
    const fill = new THREE.DirectionalLight(0xffe4cf, 1.1);
    fill.position.set(-3, 3.2, 4);
    scene.add(fill);

    const character = room.scene.getObjectByName("Human_Female") ?? room.scene.getObjectByName("Human Female");
    if (!character) throw Error("The menu character is missing.");
    function bone(name) {
        return character.getObjectByName(name) ?? character.getObjectByName(name.replaceAll(".", ""));
    }
    const head = bone("head");
    const chest = bone("chest");
    const right = ["upper_arm.R", "forearm.R", "hand.R"].map(bone);
    const left = ["upper_arm.L", "forearm.L", "hand.L"].map(bone);
    const mixer = new THREE.AnimationMixer(character);
    const action = name => mixer.clipAction(THREE.AnimationClip.findByName(room.animations, name));
    const moving = action(mode === "walk" ? "Walk" : mode === "dance" ? "Slow Walk" : "Standing Idle");
    moving.play();
    if (mode === "dance") moving.timeScale = 1.35;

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
        camera.position.set(narrow.matches ? 0 : -.25, narrow.matches ? 1.92 : 1.62, narrow.matches ? 5.50 : 5.65);
        camera.lookAt(narrow.matches ? 0 : .2, narrow.matches ? .31 : 1.00, .25);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        renderer.setSize(width, height, false);
    }

    let mount, muzzle, puff, light, tracer, shotSound;
    if (mode === "armed" && [...right, ...left].every(Boolean)) {
        const weapon = await loader.loadAsync("menu-tommy.glb");
        const mesh = weapon.scene.children[0];
        mesh.quaternion.identity();
        mesh.position.set(0, 0, .095);
        mesh.scale.multiplyScalar(2.05);
        mount = new THREE.Group();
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
            if (!mount || menu.hidden || !button || document.hidden) return false;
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
    function draw(now) {
        requestAnimationFrame(draw);
        if (menu.hidden || document.hidden || !canvas.clientWidth) {
            previous = 0;
            return;
        }
        const dt = previous ? Math.min(.05, (now-previous)/1000) : .016;
        previous = now;
        age += dt;
        mixer.update(reduceMotion ? 0 : dt);

        const mark = chosenTarget || pointerTarget;
        let x = narrow.matches ? 0 : 1.04;
        let z = .82;
        let facing = -.15;
        if (mode === "walk") {
            x += .70*Math.sin(age*.64);
            z += .34*Math.cos(age*.64);
            facing = Math.atan2(.70*Math.cos(age*.64), -.34*Math.sin(age*.64));
        } else if (mode === "dance") {
            const beat = age*5.5;
            x += .23*Math.sin(beat*.5);
            z += .14*Math.sin(beat);
            facing += .47*Math.sin(beat*.5);
            chest?.rotateZ(.19*Math.sin(beat));
            head?.rotateZ(-.13*Math.sin(beat));
        }
        character.position.set(x, 0, z);
        shadow.position.set(x,.012,z);
        if (mark && (mode === "watch" || mount) && !reduceMotion) {
            const target = aimAt(mark);
            if (target) {
                const angle = Math.atan2(target.x-x, target.z-z);
                facing = THREE.MathUtils.clamp(angle,-1.16,1.16);
                head?.rotateY(THREE.MathUtils.clamp(angle-facing,-.28,.28));
            }
        }
        character.rotation.y = approachAngle(character.rotation.y,facing,Math.min(1,dt*7));
        character.updateWorldMatrix(true,true);

        if (!mount && !reduceMotion && [...right, ...left].every(Boolean)) {
            const dancing = mode === "dance";
            for (const [arm,sign] of [[right,-1],[left,1]]) {
                const upper = arm[0].getWorldPosition(new THREE.Vector3());
                const beat = age*(dancing ? 5.5 : 3.8)+(sign>0 ? Math.PI : 0);
                const gesture = .5+.5*Math.sin(beat);
                const reach = dancing
                    ? new THREE.Vector3(sign*(.13+.13*gesture),-.26+.46*gesture,.13+.09*Math.cos(beat))
                    : new THREE.Vector3(sign*.12,-.34,.055+(mode === "walk" ? .12 : .04)*Math.sin(beat));
                grip(arm,upper.add(reach.applyAxisAngle(up,character.rotation.y)));
            }
        }
        if (mount) {
            const blink = 1-THREE.MathUtils.clamp((now-shotTime)/76,0,1);
            const target = mark ? aimAt(mark) : null;
            shoulder.copy(right[0].getWorldPosition(new THREE.Vector3()));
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
        renderer.render(scene,camera);
        if (!canvas.dataset.ready) {
            canvas.dataset.ready = mode;
            document.body.classList.add("has-menu-room");
        }
    }
    new ResizeObserver(resize).observe(canvas);
    resize();
    requestAnimationFrame(draw);
}

startScene().catch(error => console.warn("Menu room unavailable:",error.message));
