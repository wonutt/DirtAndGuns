import * as THREE from "three";

const up = new THREE.Vector3(0,1,0);

export function jointOf(character, name) {
    return character.getObjectByName(name) ?? character.getObjectByName(name.replaceAll(".", ""));
}

// Three skips writing an unchanged animation sample. Restore the last sample before adding local offsets.
export function sampleRig(mixer, joints) {
    const channels = [...new Set(joints.filter(Boolean))].map(joint => [joint,joint.quaternion.clone()]);
    return () => {
        for (const [joint, base] of channels) joint.quaternion.copy(base);
        mixer.update(0);
        for (const [joint, base] of channels) base.copy(joint.quaternion);
    };
}

function pointBone(joint, direction) {
    const rotation = joint.getWorldQuaternion(new THREE.Quaternion());
    const delta = new THREE.Quaternion().setFromUnitVectors(up.clone().applyQuaternion(rotation), direction.normalize());
    setWorldRotation(joint, delta.multiply(rotation));
}

export function setWorldRotation(joint, rotation) {
    const parent = joint.parent.getWorldQuaternion(new THREE.Quaternion());
    joint.quaternion.copy(parent.invert().multiply(rotation));
    joint.updateWorldMatrix(false,true);
}

export function solveLimb(limb, target, pole) {
    const [upper,lower,end] = limb;
    const from = upper.getWorldPosition(new THREE.Vector3());
    const direction = target.clone().sub(from);
    const a = lower.position.length()*upper.getWorldScale(new THREE.Vector3()).y;
    const b = end.position.length()*lower.getWorldScale(new THREE.Vector3()).y;
    const length = THREE.MathUtils.clamp(direction.length(), Math.abs(a-b)+.015, a+b-.004);
    direction.normalize();
    const along = (a*a-b*b+length*length)/(2*length);
    const outward = pole.clone().addScaledVector(direction,-pole.dot(direction));
    if (outward.lengthSq() < .001) outward.set(0,0,1).addScaledVector(direction,-direction.z);
    const bend = from.clone().addScaledVector(direction,along)
        .addScaledVector(outward.normalize(),Math.sqrt(Math.max(0,a*a-along*along)));
    pointBone(upper,bend.clone().sub(from));
    pointBone(lower,from.addScaledVector(direction,length).sub(bend));
}

export function plantedSteps(character) {
    const legs = ["R","L"].map(side => {
        const limb = ["thigh","shin","foot","toe"].map(name => jointOf(character,`${name}.${side}`));
        const ankle = limb[2].getWorldPosition(new THREE.Vector3());
        return {limb, ankle, footRotation: limb[2].getWorldQuaternion(new THREE.Quaternion()), toe: limb[3].quaternion.clone()};
    });
    const floorTurn = new THREE.Quaternion();
    const pitch = new THREE.Quaternion();
    const forward = new THREE.Vector3();
    const swingAxis = new THREE.Vector3(1,0,0);
    const here = new THREE.Vector3(), next = new THREE.Vector3();
    const offset = new THREE.Vector3();
    return {
        joints: legs.flatMap(leg => leg.limb),
        update(time, stride, route, heading, headingAt, crossoverAt) {
            forward.set(Math.sin(heading),0,Math.cos(heading));
            for (const [i,{limb,ankle,footRotation,toe}] of legs.entries()) {
                const cycle = time/stride + i*.5;
                const contact = (Math.floor(cycle)-i*.5)*stride;
                const phase = cycle-Math.floor(cycle);
                const swing = THREE.MathUtils.smoothstep(phase,.54,1);
                const fromTime = Math.max(0,contact+.25*stride);
                const toTime = Math.max(0,contact+1.25*stride);
                route(fromTime,here);
                route(toTime,next);
                const fromHeading = headingAt?.(fromTime) ?? 0;
                const toHeading = headingAt?.(toTime) ?? 0;
                here.add(offset.set(ankle.x,0,ankle.z).applyAxisAngle(up,fromHeading));
                next.add(offset.set(ankle.x,0,ankle.z).applyAxisAngle(up,toHeading));
                const fromCross = crossoverAt?.(fromTime) ?? 0;
                const toCross = crossoverAt?.(toTime) ?? 0;
                if (fromCross*ankle.x < 0) {
                    here.x += fromCross;
                    here.z += .055;
                }
                if (toCross*ankle.x < 0) {
                    next.x += toCross;
                    next.z += .055;
                }
                const distance = here.distanceTo(next);
                const lift = .085*Math.min(1,distance/.14)*Math.sin(Math.PI*swing);
                here.lerp(next,swing);
                here.y = ankle.y + lift;
                solveLimb(limb,here,forward);
                const tilt = .20*Math.sin(Math.PI*2*swing)*Math.min(1,distance/.14);
                const delta = toHeading-fromHeading;
                floorTurn.setFromAxisAngle(up,fromHeading+swing*Math.atan2(Math.sin(delta),Math.cos(delta)));
                pitch.setFromAxisAngle(swingAxis,tilt);
                setWorldRotation(limb[2],floorTurn.clone().multiply(pitch).multiply(footRotation));
                limb[3].quaternion.copy(toe);
            }
        }
    };
}
